import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Rate limiting configuration for admin operations
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_OPERATIONS_PER_WINDOW = 10;
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

function checkAdminRateLimit(adminId: string): { allowed: boolean; retryAfter?: number } {
  const now = Date.now();
  const record = rateLimitStore.get(adminId);
  
  if (!record || now > record.resetTime) {
    rateLimitStore.set(adminId, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true };
  }
  
  if (record.count >= MAX_OPERATIONS_PER_WINDOW) {
    const retryAfter = Math.ceil((record.resetTime - now) / 1000);
    return { allowed: false, retryAfter };
  }
  
  record.count++;
  return { allowed: true };
}

// Input validation schema - roles validated dynamically from database
const CreateUserSchema = z.object({
  email: z.string()
    .email("Invalid email format")
    .max(255, "Email must be less than 255 characters")
    .transform(val => val.toLowerCase().trim()),
  password: z.string()
    .min(6, "Password must be at least 6 characters")
    .max(100, "Password must be less than 100 characters"),
  fullName: z.string()
    .min(1, "Full name is required")
    .max(100, "Full name must be less than 100 characters")
    .transform(val => val.trim()),
  companyName: z.string()
    .max(100, "Company name must be less than 100 characters")
    .transform(val => val.trim())
    .optional(),
  roles: z.array(z.string())
    .min(1, "At least one role is required")
    .max(10, "Maximum 10 roles allowed")
    .refine(
      (roles) => !roles.includes("tenant"),
      {
        message:
          "Admin-created users cannot have the 'tenant' role. Tenants " +
          "must register themselves through the public signup form. " +
          "Use a staff/approver role instead.",
      }
    ),
});

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Get the authorization header
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Missing authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Create client with user's token to verify identity
    const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    // Verify the user is authenticated
    const { data: { user }, error: authError } = await supabaseUser.auth.getUser();
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized - Invalid token" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check if user has admin role using service role client
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey);
    
    const { data: adminRole, error: roleError } = await supabaseAdmin
      .from("user_roles")
      .select("role_id, roles!inner(name)")
      .eq("user_id", user.id)
      .eq("roles.name", "admin")
      .single();

    if (roleError || !adminRole) {
      return new Response(
        JSON.stringify({ error: "Forbidden - Admin access required" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check rate limit for admin
    const rateLimitResult = checkAdminRateLimit(user.id);
    if (!rateLimitResult.allowed) {
      console.warn("Rate limit exceeded for admin:", user.id);
      return new Response(
        JSON.stringify({ error: "Too many requests. Please wait before creating more users." }),
        { 
          status: 429, 
          headers: { 
            ...corsHeaders, 
            "Content-Type": "application/json",
            "Retry-After": String(rateLimitResult.retryAfter)
          } 
        }
      );
    }

    // Parse and validate request body
    const rawBody = await req.json();
    const parseResult = CreateUserSchema.safeParse(rawBody);
    
    if (!parseResult.success) {
      const errorMessages = parseResult.error.errors.map(e => e.message).join(", ");
      console.error("Validation failed:", parseResult.error.errors);
      return new Response(
        JSON.stringify({ error: `Validation failed: ${errorMessages}` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { email, password, fullName, companyName, roles } = parseResult.data;
    
    // Validate that all roles exist in the database
    const { data: validRolesData, error: rolesQueryError } = await supabaseAdmin
      .from("roles")
      .select("name")
      .in("name", roles);
    
    if (rolesQueryError) {
      console.error("Error fetching roles:", rolesQueryError);
      return new Response(
        JSON.stringify({ error: "Failed to validate roles" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    
    const validRoleNames = new Set(validRolesData?.map(r => r.name) || []);
    const invalidRoles = roles.filter(r => !validRoleNames.has(r));
    
    if (invalidRoles.length > 0) {
      console.error("Invalid roles provided:", invalidRoles);
      return new Response(
        JSON.stringify({ error: `Invalid roles: ${invalidRoles.join(", ")}` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    
    console.log("Creating user with roles:", roles);

    // Create the user using admin API
    const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // Auto-confirm email
      // Server-only marker. Supabase Auth writes app_metadata after inserting
      // the user, so handle_new_user() cannot see it and treats the account as
      // a self-signup: 'pending', with the tenant role. Both are put right below.
      app_metadata: { admin_created: 'true' },
      user_metadata: {
        full_name: fullName,
        admin_created: 'true',
      },
    });

    if (createError) {
      console.error("Error creating user:", createError);
      return new Response(
        JSON.stringify({ error: createError.message }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Approve the account (an admin created it) and make sure the profile has
    // the right email and full_name. If this fails the account stays in Pending
    // Approvals, where an admin can still approve it.
    if (newUser.user) {
      const { error: profileError } = await supabaseAdmin
        .from("profiles")
        .update({
          email: email,
          full_name: fullName,
          company_name: companyName || undefined,
          account_status: "approved",
          account_approved_at: new Date().toISOString(),
          account_reviewed_by: user.id,
        })
        .eq("id", newUser.user.id);

      if (profileError) {
        console.error("Error updating profile:", profileError);
      }

      // Staff must not keep the tenant role the sign-up trigger gives.
      const { data: tenantRole, error: tenantRoleError } = await supabaseAdmin
        .from("roles").select("id").eq("name", "tenant").maybeSingle();
      if (tenantRoleError) {
        console.error("Error looking up the tenant role:", tenantRoleError);
      } else if (tenantRole) {
        const { error: removeError } = await supabaseAdmin
          .from("user_roles")
          .delete()
          .eq("user_id", newUser.user.id)
          .eq("role_id", tenantRole.id);
        if (removeError) console.error("Error removing the tenant role:", removeError);
      }
    }

    // Add the roles the admin chose.
    //
    // Note: the request schema already rejects 'tenant' in the roles
    // array, so this loop only ever inserts staff/approver roles.
    if (roles && roles.length > 0 && newUser.user) {
      const { data: rolesData } = await supabaseAdmin
        .from("roles")
        .select("id, name")
        .in("name", roles);

      const roleMap = new Map(rolesData?.map(r => [r.name, r.id]) || []);

      // Insert each role. If the role name doesn't resolve to an ID
      // (admin sent a role that doesn't exist), the earlier validation
      // already returned 400 — this is just a paranoid lookup.
      for (const role of roles) {
        const roleId = roleMap.get(role);
        if (roleId) {
          const { error: insertErr } = await supabaseAdmin
            .from("user_roles")
            .insert({ user_id: newUser.user.id, role_id: roleId });
          if (insertErr) {
            console.error(`Failed to assign role ${role}:`, insertErr);
          }
        }
      }
    }

    console.log("User created successfully:", newUser.user?.id);

    return new Response(
      JSON.stringify({ 
        success: true, 
        user: { 
          id: newUser.user?.id, 
          email: newUser.user?.email 
        } 
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error) {
    console.error("Unexpected error:", error);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
