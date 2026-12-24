export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          created_at: string
          details: string | null
          id: string
          performed_by: string
          performed_by_id: string | null
          permit_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: string | null
          id?: string
          performed_by: string
          performed_by_id?: string | null
          permit_id: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: string | null
          id?: string
          performed_by?: string
          performed_by_id?: string | null
          permit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_logs_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_deletion_logs: {
        Row: {
          action: string
          created_at: string
          id: string
          performed_by: string
          performed_by_email: string
          performed_by_name: string
          record_details: string | null
          record_id: string
          record_identifier: string
          record_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          performed_by: string
          performed_by_email: string
          performed_by_name: string
          record_details?: string | null
          record_id: string
          record_identifier: string
          record_type: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          performed_by?: string
          performed_by_email?: string
          performed_by_name?: string
          record_details?: string | null
          record_id?: string
          record_identifier?: string
          record_type?: string
        }
        Relationships: []
      }
      approval_delegations: {
        Row: {
          created_at: string
          delegate_id: string
          delegator_id: string
          id: string
          is_active: boolean
          reason: string | null
          role_id: string | null
          updated_at: string
          valid_from: string
          valid_to: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delegate_id: string
          delegator_id: string
          id?: string
          is_active?: boolean
          reason?: string | null
          role_id?: string | null
          updated_at?: string
          valid_from: string
          valid_to: string
        }
        Update: {
          created_at?: string
          delegate_id?: string
          delegator_id?: string
          id?: string
          is_active?: boolean
          reason?: string | null
          role_id?: string | null
          updated_at?: string
          valid_from?: string
          valid_to?: string
        }
        Relationships: [
          {
            foreignKeyName: "approval_delegations_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "approver_setup_audit"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "approval_delegations_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "approval_delegations_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      contractors: {
        Row: {
          contact_person: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          is_active: boolean
          name: string
          normalized_name: string | null
          notes: string | null
          phone: string | null
          trade: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_person?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          normalized_name?: never
          notes?: string | null
          phone?: string | null
          trade?: string | null
          updated_at?: string
        }
        Update: {
          contact_person?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          normalized_name?: never
          notes?: string | null
          phone?: string | null
          trade?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      departments: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      device_tokens: {
        Row: {
          created_at: string
          device_info: string | null
          id: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_info?: string | null
          id?: string
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_info?: string | null
          id?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      email_delivery_logs: {
        Row: {
          attempt_count: number
          attempt_history: NonNullable<Json>
          created_at: string
          delivered_at: string | null
          duration_ms: number | null
          error_message: string | null
          has_attachment: boolean
          id: string
          last_status_code: number | null
          notification_type: string | null
          permit_id: string | null
          permit_no: string | null
          provider: string
          recipient_count: number
          recipients: string[]
          status: string
          subject: string | null
          throttle_count: number
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          attempt_history?: NonNullable<Json>
          created_at?: string
          delivered_at?: string | null
          duration_ms?: number | null
          error_message?: string | null
          has_attachment?: boolean
          id?: string
          last_status_code?: number | null
          notification_type?: string | null
          permit_id?: string | null
          permit_no?: string | null
          provider?: string
          recipient_count?: number
          recipients?: string[]
          status: string
          subject?: string | null
          throttle_count?: number
        }
        Update: {
          attempt_count?: number
          attempt_history?: NonNullable<Json>
          created_at?: string
          delivered_at?: string | null
          duration_ms?: number | null
          error_message?: string | null
          has_attachment?: boolean
          id?: string
          last_status_code?: number | null
          notification_type?: string | null
          permit_id?: string | null
          permit_no?: string | null
          provider?: string
          recipient_count?: number
          recipients?: string[]
          status?: string
          subject?: string | null
          throttle_count?: number
        }
        Relationships: []
      }
      gate_pass_approvals: {
        Row: {
          approved_at: string | null
          approver_email: string | null
          approver_name: string | null
          approver_user_id: string | null
          auth_method: string | null
          comments: string | null
          created_at: string
          device_info: Json | null
          extra: Json | null
          gate_pass_id: string
          id: string
          ip_address: string | null
          role_id: string | null
          role_name: string
          signature: string | null
          signature_hash: string | null
          status: string
          template_version: number | null
          updated_at: string
          user_agent: string | null
          webauthn_credential_id: string | null
          workflow_step_id: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approver_email?: string | null
          approver_name?: string | null
          approver_user_id?: string | null
          auth_method?: string | null
          comments?: string | null
          created_at?: string
          device_info?: Json | null
          extra?: Json | null
          gate_pass_id: string
          id?: string
          ip_address?: string | null
          role_id?: string | null
          role_name: string
          signature?: string | null
          signature_hash?: string | null
          status?: string
          template_version?: number | null
          updated_at?: string
          user_agent?: string | null
          webauthn_credential_id?: string | null
          workflow_step_id?: string | null
        }
        Update: {
          approved_at?: string | null
          approver_email?: string | null
          approver_name?: string | null
          approver_user_id?: string | null
          auth_method?: string | null
          comments?: string | null
          created_at?: string
          device_info?: Json | null
          extra?: Json | null
          gate_pass_id?: string
          id?: string
          ip_address?: string | null
          role_id?: string | null
          role_name?: string
          signature?: string | null
          signature_hash?: string | null
          status?: string
          template_version?: number | null
          updated_at?: string
          user_agent?: string | null
          webauthn_credential_id?: string | null
          workflow_step_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gate_pass_approvals_gate_pass_id_fkey"
            columns: ["gate_pass_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["gate_pass_id"]
          },
          {
            foreignKeyName: "gate_pass_approvals_gate_pass_id_fkey"
            columns: ["gate_pass_id"]
            isOneToOne: false
            referencedRelation: "gate_passes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gate_pass_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "approver_setup_audit"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "gate_pass_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "gate_pass_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gate_pass_approvals_webauthn_credential_id_fkey"
            columns: ["webauthn_credential_id"]
            isOneToOne: false
            referencedRelation: "webauthn_credentials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gate_pass_approvals_workflow_step_id_fkey"
            columns: ["workflow_step_id"]
            isOneToOne: false
            referencedRelation: "workflow_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      gate_pass_comments: {
        Row: {
          approval_id: string | null
          author_department_id: string | null
          author_id: string
          author_name: string | null
          body: string
          created_at: string
          gate_pass_id: string
          id: string
          tier: string
        }
        ComputedFields: never
        Insert: {
          approval_id?: string | null
          author_department_id?: string | null
          author_id: string
          author_name?: string | null
          body: string
          created_at?: string
          gate_pass_id: string
          id?: string
          tier?: string
        }
        Update: {
          approval_id?: string | null
          author_department_id?: string | null
          author_id?: string
          author_name?: string | null
          body?: string
          created_at?: string
          gate_pass_id?: string
          id?: string
          tier?: string
        }
        Relationships: [
          {
            foreignKeyName: "gate_pass_comments_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gate_pass_comments_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gate_pass_comments_author_department_id_fkey"
            columns: ["author_department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gate_pass_comments_gate_pass_id_fkey"
            columns: ["gate_pass_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["gate_pass_id"]
          },
          {
            foreignKeyName: "gate_pass_comments_gate_pass_id_fkey"
            columns: ["gate_pass_id"]
            isOneToOne: false
            referencedRelation: "gate_passes"
            referencedColumns: ["id"]
          },
        ]
      }
      gate_pass_items: {
        Row: {
          gate_pass_id: string
          id: string
          is_high_value: boolean
          item_details: string
          quantity: string
          remarks: string | null
          serial_number: number
        }
        ComputedFields: never
        Insert: {
          gate_pass_id: string
          id?: string
          is_high_value?: boolean
          item_details: string
          quantity?: string
          remarks?: string | null
          serial_number: number
        }
        Update: {
          gate_pass_id?: string
          id?: string
          is_high_value?: boolean
          item_details?: string
          quantity?: string
          remarks?: string | null
          serial_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "gate_pass_items_gate_pass_id_fkey"
            columns: ["gate_pass_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["gate_pass_id"]
          },
          {
            foreignKeyName: "gate_pass_items_gate_pass_id_fkey"
            columns: ["gate_pass_id"]
            isOneToOne: false
            referencedRelation: "gate_passes"
            referencedColumns: ["id"]
          },
        ]
      }
      gate_pass_type_workflows: {
        Row: {
          created_at: string | null
          id: string
          pass_type: string
          updated_at: string | null
          workflow_template_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          pass_type: string
          updated_at?: string | null
          workflow_template_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          pass_type?: string
          updated_at?: string | null
          workflow_template_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gate_pass_type_workflows_workflow_template_id_fkey"
            columns: ["workflow_template_id"]
            isOneToOne: false
            referencedRelation: "workflow_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      gate_passes: {
        Row: {
          archived_at: string | null
          archived_by: string | null
          client_contractor_name: string | null
          client_rep_contact: string | null
          client_rep_email: string | null
          client_rep_name: string | null
          completed_at: string | null
          completed_by: string | null
          contractor_id: string | null
          cr_coordinator_comments: string | null
          cr_coordinator_date: string | null
          cr_coordinator_name: string | null
          cr_coordinator_signature: string | null
          created_at: string
          created_on_behalf_by: string | null
          date_of_request: string
          delivery_area: string | null
          delivery_type: string | null
          finance_comments: string | null
          finance_date: string | null
          finance_name: string | null
          finance_signature: string | null
          has_high_value_asset: boolean
          head_cr_comments: string | null
          head_cr_date: string | null
          head_cr_name: string | null
          head_cr_signature: string | null
          hm_security_pmd_comments: string | null
          hm_security_pmd_date: string | null
          hm_security_pmd_material_action: string | null
          hm_security_pmd_name: string | null
          hm_security_pmd_signature: string | null
          id: string
          is_archived: boolean
          pass_category: string
          pass_no: string
          pass_type: string
          pdf_url: string | null
          purpose: string | null
          requester_email: string
          requester_id: string
          requester_name: string
          security_cctv_confirmed: boolean | null
          security_comments: string | null
          security_date: string | null
          security_name: string | null
          security_pmd_comments: string | null
          security_pmd_date: string | null
          security_pmd_material_action: string | null
          security_pmd_name: string | null
          security_pmd_signature: string | null
          security_signature: string | null
          shifting_method: string | null
          status: string
          store_manager_comments: string | null
          store_manager_date: string | null
          store_manager_name: string | null
          store_manager_signature: string | null
          time_from: string | null
          time_to: string | null
          unit_floor: string | null
          updated_at: string
          valid_from: string | null
          valid_to: string | null
          vehicle_license_plate: string | null
          vehicle_make_model: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          archived_by?: string | null
          client_contractor_name?: string | null
          client_rep_contact?: string | null
          client_rep_email?: string | null
          client_rep_name?: string | null
          completed_at?: string | null
          completed_by?: string | null
          contractor_id?: string | null
          cr_coordinator_comments?: string | null
          cr_coordinator_date?: string | null
          cr_coordinator_name?: string | null
          cr_coordinator_signature?: string | null
          created_at?: string
          created_on_behalf_by?: string | null
          date_of_request?: string
          delivery_area?: string | null
          delivery_type?: string | null
          finance_comments?: string | null
          finance_date?: string | null
          finance_name?: string | null
          finance_signature?: string | null
          has_high_value_asset?: boolean
          head_cr_comments?: string | null
          head_cr_date?: string | null
          head_cr_name?: string | null
          head_cr_signature?: string | null
          hm_security_pmd_comments?: string | null
          hm_security_pmd_date?: string | null
          hm_security_pmd_material_action?: string | null
          hm_security_pmd_name?: string | null
          hm_security_pmd_signature?: string | null
          id?: string
          is_archived?: boolean
          pass_category: string
          pass_no: string
          pass_type: string
          pdf_url?: string | null
          purpose?: string | null
          requester_email: string
          requester_id: string
          requester_name: string
          security_cctv_confirmed?: boolean | null
          security_comments?: string | null
          security_date?: string | null
          security_name?: string | null
          security_pmd_comments?: string | null
          security_pmd_date?: string | null
          security_pmd_material_action?: string | null
          security_pmd_name?: string | null
          security_pmd_signature?: string | null
          security_signature?: string | null
          shifting_method?: string | null
          status?: string
          store_manager_comments?: string | null
          store_manager_date?: string | null
          store_manager_name?: string | null
          store_manager_signature?: string | null
          time_from?: string | null
          time_to?: string | null
          unit_floor?: string | null
          updated_at?: string
          valid_from?: string | null
          valid_to?: string | null
          vehicle_license_plate?: string | null
          vehicle_make_model?: string | null
        }
        Update: {
          archived_at?: string | null
          archived_by?: string | null
          client_contractor_name?: string | null
          client_rep_contact?: string | null
          client_rep_email?: string | null
          client_rep_name?: string | null
          completed_at?: string | null
          completed_by?: string | null
          contractor_id?: string | null
          cr_coordinator_comments?: string | null
          cr_coordinator_date?: string | null
          cr_coordinator_name?: string | null
          cr_coordinator_signature?: string | null
          created_at?: string
          created_on_behalf_by?: string | null
          date_of_request?: string
          delivery_area?: string | null
          delivery_type?: string | null
          finance_comments?: string | null
          finance_date?: string | null
          finance_name?: string | null
          finance_signature?: string | null
          has_high_value_asset?: boolean
          head_cr_comments?: string | null
          head_cr_date?: string | null
          head_cr_name?: string | null
          head_cr_signature?: string | null
          hm_security_pmd_comments?: string | null
          hm_security_pmd_date?: string | null
          hm_security_pmd_material_action?: string | null
          hm_security_pmd_name?: string | null
          hm_security_pmd_signature?: string | null
          id?: string
          is_archived?: boolean
          pass_category?: string
          pass_no?: string
          pass_type?: string
          pdf_url?: string | null
          purpose?: string | null
          requester_email?: string
          requester_id?: string
          requester_name?: string
          security_cctv_confirmed?: boolean | null
          security_comments?: string | null
          security_date?: string | null
          security_name?: string | null
          security_pmd_comments?: string | null
          security_pmd_date?: string | null
          security_pmd_material_action?: string | null
          security_pmd_name?: string | null
          security_pmd_signature?: string | null
          security_signature?: string | null
          shifting_method?: string | null
          status?: string
          store_manager_comments?: string | null
          store_manager_date?: string | null
          store_manager_name?: string | null
          store_manager_signature?: string | null
          time_from?: string | null
          time_to?: string | null
          unit_floor?: string | null
          updated_at?: string
          valid_from?: string | null
          valid_to?: string | null
          vehicle_license_plate?: string | null
          vehicle_make_model?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gate_passes_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "contractors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gate_passes_created_on_behalf_by_fkey"
            columns: ["created_on_behalf_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          gate_pass_id: string | null
          id: string
          is_read: boolean | null
          message: string | null
          permit_id: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          gate_pass_id?: string | null
          id?: string
          is_read?: boolean | null
          message?: string | null
          permit_id?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          gate_pass_id?: string | null
          id?: string
          is_read?: boolean | null
          message?: string | null
          permit_id?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_gate_pass_id_fkey"
            columns: ["gate_pass_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["gate_pass_id"]
          },
          {
            foreignKeyName: "notifications_gate_pass_id_fkey"
            columns: ["gate_pass_id"]
            isOneToOne: false
            referencedRelation: "gate_passes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          category: string
          created_at: string | null
          description: string | null
          id: string
          label: string
          name: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string | null
          description?: string | null
          id?: string
          label: string
          name: string
        }
        Update: {
          category?: string
          created_at?: string | null
          description?: string | null
          id?: string
          label?: string
          name?: string
        }
        Relationships: []
      }
      permit_adhoc_approvals: {
        Row: {
          approved_at: string | null
          auth_method: string | null
          comments: string | null
          created_at: string
          id: string
          permit_id: string
          request_note: string | null
          requested_by_role: string
          requested_by_user_id: string
          signature: string | null
          signature_hash: string | null
          status: string
          target_role: string
          target_user_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          auth_method?: string | null
          comments?: string | null
          created_at?: string
          id?: string
          permit_id: string
          request_note?: string | null
          requested_by_role: string
          requested_by_user_id: string
          signature?: string | null
          signature_hash?: string | null
          status?: string
          target_role: string
          target_user_id: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          auth_method?: string | null
          comments?: string | null
          created_at?: string
          id?: string
          permit_id?: string
          request_note?: string | null
          requested_by_role?: string
          requested_by_user_id?: string
          signature?: string | null
          signature_hash?: string | null
          status?: string
          target_role?: string
          target_user_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "permit_adhoc_approvals_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
        ]
      }
      permit_amendments: {
        Row: {
          added_id_count: number | null
          amendment_type: string
          created_at: string
          id: string
          new_date_to: string | null
          new_time_to: string | null
          old_date_to: string | null
          old_time_to: string | null
          permit_id: string
          reason: string | null
          requested_by: string | null
          requested_by_name: string | null
          resolution_comment: string | null
          resolved_at: string | null
          resolved_by: string | null
          resolved_by_name: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          added_id_count?: number | null
          amendment_type: string
          created_at?: string
          id?: string
          new_date_to?: string | null
          new_time_to?: string | null
          old_date_to?: string | null
          old_time_to?: string | null
          permit_id: string
          reason?: string | null
          requested_by?: string | null
          requested_by_name?: string | null
          resolution_comment?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          resolved_by_name?: string | null
          status?: string
        }
        Update: {
          added_id_count?: number | null
          amendment_type?: string
          created_at?: string
          id?: string
          new_date_to?: string | null
          new_time_to?: string | null
          old_date_to?: string | null
          old_time_to?: string | null
          permit_id?: string
          reason?: string | null
          requested_by?: string | null
          requested_by_name?: string | null
          resolution_comment?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          resolved_by_name?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "permit_amendments_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
        ]
      }
      permit_approvals: {
        Row: {
          approved_at: string | null
          approver_email: string | null
          approver_name: string | null
          approver_user_id: string | null
          auth_method: string | null
          comments: string | null
          created_at: string
          device_info: Json | null
          id: string
          ip_address: string | null
          permit_id: string
          role_id: string | null
          role_name: string
          signature: string | null
          signature_hash: string | null
          status: string
          template_version: number | null
          updated_at: string
          user_agent: string | null
          webauthn_credential_id: string | null
          workflow_step_id: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approver_email?: string | null
          approver_name?: string | null
          approver_user_id?: string | null
          auth_method?: string | null
          comments?: string | null
          created_at?: string
          device_info?: Json | null
          id?: string
          ip_address?: string | null
          permit_id: string
          role_id?: string | null
          role_name: string
          signature?: string | null
          signature_hash?: string | null
          status?: string
          template_version?: number | null
          updated_at?: string
          user_agent?: string | null
          webauthn_credential_id?: string | null
          workflow_step_id?: string | null
        }
        Update: {
          approved_at?: string | null
          approver_email?: string | null
          approver_name?: string | null
          approver_user_id?: string | null
          auth_method?: string | null
          comments?: string | null
          created_at?: string
          device_info?: Json | null
          id?: string
          ip_address?: string | null
          permit_id?: string
          role_id?: string | null
          role_name?: string
          signature?: string | null
          signature_hash?: string | null
          status?: string
          template_version?: number | null
          updated_at?: string
          user_agent?: string | null
          webauthn_credential_id?: string | null
          workflow_step_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "permit_approvals_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permit_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "approver_setup_audit"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "permit_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "permit_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permit_approvals_webauthn_credential_id_fkey"
            columns: ["webauthn_credential_id"]
            isOneToOne: false
            referencedRelation: "webauthn_credentials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permit_approvals_workflow_step_id_fkey"
            columns: ["workflow_step_id"]
            isOneToOne: false
            referencedRelation: "workflow_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      permit_attachments: {
        Row: {
          created_at: string
          document_type: Database["public"]["Enums"]["document_category"]
          extracted_at: string | null
          extracted_expiry_date: string | null
          extracted_id_number: string | null
          extracted_issue_date: string | null
          extracted_name: string | null
          extracted_nationality: string | null
          extraction_error: string | null
          extraction_status: Database["public"]["Enums"]["extraction_status"]
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          is_valid: boolean | null
          mime_type: string | null
          permit_id: string
          portal_file_id: string | null
          updated_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_type?: Database["public"]["Enums"]["document_category"]
          extracted_at?: string | null
          extracted_expiry_date?: string | null
          extracted_id_number?: string | null
          extracted_issue_date?: string | null
          extracted_name?: string | null
          extracted_nationality?: string | null
          extraction_error?: string | null
          extraction_status?: Database["public"]["Enums"]["extraction_status"]
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          is_valid?: boolean | null
          mime_type?: string | null
          permit_id: string
          portal_file_id?: string | null
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          document_type?: Database["public"]["Enums"]["document_category"]
          extracted_at?: string | null
          extracted_expiry_date?: string | null
          extracted_id_number?: string | null
          extracted_issue_date?: string | null
          extracted_name?: string | null
          extracted_nationality?: string | null
          extraction_error?: string | null
          extraction_status?: Database["public"]["Enums"]["extraction_status"]
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          is_valid?: boolean | null
          mime_type?: string | null
          permit_id?: string
          portal_file_id?: string | null
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "permit_attachments_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
        ]
      }
      permit_comments: {
        Row: {
          approval_id: string | null
          author_department_id: string | null
          author_id: string
          author_name: string | null
          body: string
          created_at: string
          id: string
          permit_id: string
          tier: string
        }
        ComputedFields: never
        Insert: {
          approval_id?: string | null
          author_department_id?: string | null
          author_id: string
          author_name?: string | null
          body: string
          created_at?: string
          id?: string
          permit_id: string
          tier?: string
        }
        Update: {
          approval_id?: string | null
          author_department_id?: string | null
          author_id?: string
          author_name?: string | null
          body?: string
          created_at?: string
          id?: string
          permit_id?: string
          tier?: string
        }
        Relationships: [
          {
            foreignKeyName: "permit_comments_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: false
            referencedRelation: "permit_active_approvers"
            referencedColumns: ["approval_id"]
          },
          {
            foreignKeyName: "permit_comments_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: false
            referencedRelation: "permit_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permit_comments_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: false
            referencedRelation: "permit_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permit_comments_author_department_id_fkey"
            columns: ["author_department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permit_comments_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
        ]
      }
      permit_step_forwards: {
        Row: {
          created_at: string
          forwarded_by: string
          forwarded_to: string
          id: string
          is_active: boolean
          permit_id: string
          role_id: string
          role_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          forwarded_by: string
          forwarded_to: string
          id?: string
          is_active?: boolean
          permit_id: string
          role_id: string
          role_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          forwarded_by?: string
          forwarded_to?: string
          id?: string
          is_active?: boolean
          permit_id?: string
          role_id?: string
          role_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "permit_step_forwards_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permit_step_forwards_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "approver_setup_audit"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "permit_step_forwards_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "permit_step_forwards_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      permit_workflow_audit: {
        Row: {
          created_at: string | null
          id: string
          ip_address: string | null
          modification_type: string
          modified_by: string | null
          modified_by_email: string
          modified_by_name: string
          new_steps: Json | null
          new_work_type_id: string | null
          original_steps: Json | null
          original_work_type_id: string | null
          permit_id: string
          reason: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          ip_address?: string | null
          modification_type: string
          modified_by?: string | null
          modified_by_email: string
          modified_by_name: string
          new_steps?: Json | null
          new_work_type_id?: string | null
          original_steps?: Json | null
          original_work_type_id?: string | null
          permit_id: string
          reason?: string | null
          user_agent?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          ip_address?: string | null
          modification_type?: string
          modified_by?: string | null
          modified_by_email?: string
          modified_by_name?: string
          new_steps?: Json | null
          new_work_type_id?: string | null
          original_steps?: Json | null
          original_work_type_id?: string | null
          permit_id?: string
          reason?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "permit_workflow_audit_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
        ]
      }
      permit_workflow_overrides: {
        Row: {
          created_at: string | null
          created_by: string | null
          id: string
          is_required: boolean
          permit_id: string
          workflow_step_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_required: boolean
          permit_id: string
          workflow_step_id: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_required?: boolean
          permit_id?: string
          workflow_step_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "permit_workflow_overrides_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permit_workflow_overrides_workflow_step_id_fkey"
            columns: ["workflow_step_id"]
            isOneToOne: false
            referencedRelation: "workflow_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_approved_at: string | null
          account_rejected_at: string | null
          account_rejection_reason: string | null
          account_reviewed_by: string | null
          account_status: string
          actor_type: string
          auth_preference: string | null
          company_id: string | null
          company_logo: string | null
          company_name: string | null
          created_at: string
          department_id: string | null
          email: string
          floor: string | null
          full_name: string | null
          id: string
          initials_data: string | null
          invitation_sent_at: string | null
          is_active: boolean | null
          is_vip: boolean
          phone: string | null
          signature_data: string | null
          signature_updated_at: string | null
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_approved_at?: string | null
          account_rejected_at?: string | null
          account_rejection_reason?: string | null
          account_reviewed_by?: string | null
          account_status?: string
          actor_type?: string
          auth_preference?: string | null
          company_id?: string | null
          company_logo?: string | null
          company_name?: string | null
          created_at?: string
          department_id?: string | null
          email: string
          floor?: string | null
          full_name?: string | null
          id: string
          initials_data?: string | null
          invitation_sent_at?: string | null
          is_active?: boolean | null
          is_vip?: boolean
          phone?: string | null
          signature_data?: string | null
          signature_updated_at?: string | null
          unit?: string | null
          updated_at?: string
        }
        Update: {
          account_approved_at?: string | null
          account_rejected_at?: string | null
          account_rejection_reason?: string | null
          account_reviewed_by?: string | null
          account_status?: string
          actor_type?: string
          auth_preference?: string | null
          company_id?: string | null
          company_logo?: string | null
          company_name?: string | null
          created_at?: string
          department_id?: string | null
          email?: string
          floor?: string | null
          full_name?: string | null
          id?: string
          initials_data?: string | null
          invitation_sent_at?: string | null
          is_active?: boolean | null
          is_vip?: boolean
          phone?: string | null
          signature_data?: string | null
          signature_updated_at?: string | null
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      public_submission_log: {
        Row: {
          created_at: string
          id: string
          ip: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ip: string
        }
        Update: {
          created_at?: string
          id?: string
          ip?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      request_category_work_types: {
        Row: {
          request_category: string
          updated_at: string
          work_type_id: string
        }
        ComputedFields: never
        Insert: {
          request_category: string
          updated_at?: string
          work_type_id: string
        }
        Update: {
          request_category?: string
          updated_at?: string
          work_type_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_category_work_types_work_type_id_fkey"
            columns: ["work_type_id"]
            isOneToOne: false
            referencedRelation: "work_types"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string | null
          id: string
          permission_id: string
          role_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          permission_id: string
          role_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "approver_setup_audit"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          is_system: boolean | null
          label: string
          name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_system?: boolean | null
          label: string
          name: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_system?: boolean | null
          label?: string
          name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      sharepoint_settings: {
        Row: {
          enabled: boolean
          filename_template: string | null
          folder_path: string | null
          id: boolean
          last_test_at: string | null
          last_test_message: string | null
          last_test_ok: boolean | null
          library_name: string | null
          site_hostname: string | null
          site_path: string | null
          timezone: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          filename_template?: string | null
          folder_path?: string | null
          id?: boolean
          last_test_at?: string | null
          last_test_message?: string | null
          last_test_ok?: boolean | null
          library_name?: string | null
          site_hostname?: string | null
          site_path?: string | null
          timezone?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          filename_template?: string | null
          folder_path?: string | null
          id?: boolean
          last_test_at?: string | null
          last_test_message?: string | null
          last_test_ok?: boolean | null
          library_name?: string | null
          site_hostname?: string | null
          site_path?: string | null
          timezone?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      sharepoint_uploads: {
        Row: {
          created_at: string
          error_message: string | null
          folder_path: string | null
          id: string
          permit_id: string | null
          permit_no: string | null
          status: string
          web_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          folder_path?: string | null
          id?: string
          permit_id?: string | null
          permit_no?: string | null
          status: string
          web_url?: string | null
        }
        Update: {
          created_at?: string
          error_message?: string | null
          folder_path?: string | null
          id?: string
          permit_id?: string | null
          permit_no?: string | null
          status?: string
          web_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sharepoint_uploads_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
        ]
      }
      signature_audit_logs: {
        Row: {
          action: string
          auth_method: string | null
          created_at: string
          device_info: Json | null
          gate_pass_id: string | null
          id: string
          ip_address: string | null
          password_verified: boolean | null
          permit_id: string | null
          role: string
          signature_hash: string | null
          user_agent: string | null
          user_email: string
          user_id: string
          user_name: string
          webauthn_credential_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          auth_method?: string | null
          created_at?: string
          device_info?: Json | null
          gate_pass_id?: string | null
          id?: string
          ip_address?: string | null
          password_verified?: boolean | null
          permit_id?: string | null
          role: string
          signature_hash?: string | null
          user_agent?: string | null
          user_email: string
          user_id: string
          user_name: string
          webauthn_credential_id?: string | null
        }
        Update: {
          action?: string
          auth_method?: string | null
          created_at?: string
          device_info?: Json | null
          gate_pass_id?: string | null
          id?: string
          ip_address?: string | null
          password_verified?: boolean | null
          permit_id?: string | null
          role?: string
          signature_hash?: string | null
          user_agent?: string | null
          user_email?: string
          user_id?: string
          user_name?: string
          webauthn_credential_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signature_audit_logs_gate_pass_id_fkey"
            columns: ["gate_pass_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["gate_pass_id"]
          },
          {
            foreignKeyName: "signature_audit_logs_gate_pass_id_fkey"
            columns: ["gate_pass_id"]
            isOneToOne: false
            referencedRelation: "gate_passes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signature_audit_logs_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signature_audit_logs_webauthn_credential_id_fkey"
            columns: ["webauthn_credential_id"]
            isOneToOne: false
            referencedRelation: "webauthn_credentials"
            referencedColumns: ["id"]
          },
        ]
      }
      sla_holidays: {
        Row: {
          holiday_date: string
          id: string
          name: string | null
        }
        ComputedFields: never
        Insert: {
          holiday_date: string
          id?: string
          name?: string | null
        }
        Update: {
          holiday_date?: string
          id?: string
          name?: string | null
        }
        Relationships: []
      }
      sla_policies: {
        Row: {
          hours: number
          id: string
          updated_at: string
          urgency: string
          work_type_id: string
        }
        ComputedFields: never
        Insert: {
          hours: number
          id?: string
          updated_at?: string
          urgency?: string
          work_type_id: string
        }
        Update: {
          hours?: number
          id?: string
          updated_at?: string
          urgency?: string
          work_type_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sla_policies_work_type_id_fkey"
            columns: ["work_type_id"]
            isOneToOne: false
            referencedRelation: "work_types"
            referencedColumns: ["id"]
          },
        ]
      }
      sla_settings: {
        Row: {
          business_end: string
          business_start: string
          clock_basis: string
          default_sla_hours: number
          id: boolean
          timezone: string
          updated_at: string
          updated_by: string | null
          working_days: number[]
        }
        ComputedFields: never
        Insert: {
          business_end?: string
          business_start?: string
          clock_basis?: string
          default_sla_hours?: number
          id?: boolean
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          working_days?: number[]
        }
        Update: {
          business_end?: string
          business_start?: string
          clock_basis?: string
          default_sla_hours?: number
          id?: boolean
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          working_days?: number[]
        }
        Relationships: []
      }
      tenant_contractors: {
        Row: {
          contractor_id: string
          first_used_at: string
          last_used_at: string
          tenant_id: string
          usage_count: number
        }
        ComputedFields: never
        Insert: {
          contractor_id: string
          first_used_at?: string
          last_used_at?: string
          tenant_id: string
          usage_count?: number
        }
        Update: {
          contractor_id?: string
          first_used_at?: string
          last_used_at?: string
          tenant_id?: string
          usage_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "tenant_contractors_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "contractors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_contractors_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_units: {
        Row: {
          created_at: string
          floor: string
          id: string
          tenant_id: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          floor?: string
          id?: string
          tenant_id: string
          unit: string
        }
        Update: {
          created_at?: string
          floor?: string
          id?: string
          tenant_id?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_units_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_activity_logs: {
        Row: {
          action_type: string
          created_at: string
          details: string | null
          id: string
          ip_address: string | null
          user_agent: string | null
          user_email: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          details?: string | null
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_email: string
          user_id: string
        }
        Update: {
          action_type?: string
          created_at?: string
          details?: string | null
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_email?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role_id: string
          user_id: string
        }
        Update: {
          id?: string
          role_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "approver_setup_audit"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      wa_action_tokens: {
        Row: {
          approver_user_id: string
          created_at: string
          expires_at: string
          id: string
          permit_id: string
          scope: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          approver_user_id: string
          created_at?: string
          expires_at: string
          id?: string
          permit_id: string
          scope: string
          token: string
          used_at?: string | null
        }
        Update: {
          approver_user_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          permit_id?: string
          scope?: string
          token?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wa_action_tokens_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
        ]
      }
      wa_messages: {
        Row: {
          body: string | null
          created_at: string
          direction: string
          id: string
          media_ref: string | null
          media_type: string | null
          permit_id: string | null
          phone: string
          session_id: string | null
          user_id: string | null
          wa_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          direction: string
          id?: string
          media_ref?: string | null
          media_type?: string | null
          permit_id?: string | null
          phone: string
          session_id?: string | null
          user_id?: string | null
          wa_message_id?: string | null
        }
        Update: {
          body?: string | null
          created_at?: string
          direction?: string
          id?: string
          media_ref?: string | null
          media_type?: string | null
          permit_id?: string | null
          phone?: string
          session_id?: string | null
          user_id?: string | null
          wa_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wa_messages_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wa_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "wa_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      wa_sessions: {
        Row: {
          collected_fields: NonNullable<Json>
          created_at: string
          expires_at: string | null
          id: string
          lang: string
          last_activity_at: string
          phone: string
          state: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          collected_fields?: NonNullable<Json>
          created_at?: string
          expires_at?: string | null
          id?: string
          lang?: string
          last_activity_at?: string
          phone: string
          state?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          collected_fields?: NonNullable<Json>
          created_at?: string
          expires_at?: string | null
          id?: string
          lang?: string
          last_activity_at?: string
          phone?: string
          state?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      webauthn_challenges: {
        Row: {
          binding: NonNullable<Json>
          challenge: string
          consumed: boolean
          created_at: string
          expires_at: string
          id: string
          purpose: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          binding?: NonNullable<Json>
          challenge: string
          consumed?: boolean
          created_at?: string
          expires_at: string
          id?: string
          purpose: string
          user_id: string
        }
        Update: {
          binding?: NonNullable<Json>
          challenge?: string
          consumed?: boolean
          created_at?: string
          expires_at?: string
          id?: string
          purpose?: string
          user_id?: string
        }
        Relationships: []
      }
      webauthn_credentials: {
        Row: {
          aaguid: string | null
          backup_eligible: boolean | null
          backup_state: boolean | null
          counter: number
          created_at: string
          credential_id: string
          device_name: string | null
          id: string
          last_used_at: string | null
          public_key: string
          transports: string[] | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          aaguid?: string | null
          backup_eligible?: boolean | null
          backup_state?: boolean | null
          counter?: number
          created_at?: string
          credential_id: string
          device_name?: string | null
          id?: string
          last_used_at?: string | null
          public_key: string
          transports?: string[] | null
          user_id: string
        }
        Update: {
          aaguid?: string | null
          backup_eligible?: boolean | null
          backup_state?: boolean | null
          counter?: number
          created_at?: string
          credential_id?: string
          device_name?: string | null
          id?: string
          last_used_at?: string | null
          public_key?: string
          transports?: string[] | null
          user_id?: string
        }
        Relationships: []
      }
      work_locations: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          location_type: string
          name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          location_type?: string
          name: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          location_type?: string
          name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      work_permits: {
        Row: {
          archived_at: string | null
          archived_by: string | null
          attachments: string[] | null
          back_of_house: boolean
          bdcr_approver_email: string | null
          bdcr_approver_name: string | null
          bdcr_comments: string | null
          bdcr_date: string | null
          bdcr_signature: string | null
          bdcr_status: string | null
          building_zone: string | null
          category_details: Json | null
          closed_by: string | null
          closed_date: string | null
          closing_clean_confirmed: boolean | null
          closing_incidents: string | null
          closing_remarks: string | null
          contact_mobile: string
          contractor_id: string | null
          contractor_name: string
          cr_coordinator_approver_email: string | null
          cr_coordinator_approver_name: string | null
          cr_coordinator_comments: string | null
          cr_coordinator_date: string | null
          cr_coordinator_signature: string | null
          cr_coordinator_status: string | null
          created_at: string
          created_on_behalf_by: string | null
          customer_service_approver_email: string | null
          customer_service_approver_name: string | null
          customer_service_comments: string | null
          customer_service_date: string | null
          customer_service_signature: string | null
          customer_service_status: string | null
          ecovert_supervisor_approver_email: string | null
          ecovert_supervisor_approver_name: string | null
          ecovert_supervisor_comments: string | null
          ecovert_supervisor_date: string | null
          ecovert_supervisor_signature: string | null
          ecovert_supervisor_status: string | null
          external_company_name: string | null
          external_contact_person: string | null
          fitout_approver_email: string | null
          fitout_approver_name: string | null
          fitout_comments: string | null
          fitout_date: string | null
          fitout_signature: string | null
          fitout_status: string | null
          floor: string
          fmsp_approval_approver_email: string | null
          fmsp_approval_approver_name: string | null
          fmsp_approval_comments: string | null
          fmsp_approval_date: string | null
          fmsp_approval_signature: string | null
          fmsp_approval_status: string | null
          head_cr_approver_email: string | null
          head_cr_approver_name: string | null
          head_cr_comments: string | null
          head_cr_date: string | null
          head_cr_signature: string | null
          head_cr_status: string | null
          helpdesk_approver_email: string | null
          helpdesk_approver_name: string | null
          helpdesk_comments: string | null
          helpdesk_date: string | null
          helpdesk_signature: string | null
          helpdesk_status: string | null
          id: string
          is_archived: boolean
          is_internal: boolean | null
          it_approver_email: string | null
          it_approver_name: string | null
          it_comments: string | null
          it_date: string | null
          it_signature: string | null
          it_status: string | null
          mpr_approver_email: string | null
          mpr_approver_name: string | null
          mpr_comments: string | null
          mpr_date: string | null
          mpr_signature: string | null
          mpr_status: string | null
          parent_permit_id: string | null
          pd_approver_email: string | null
          pd_approver_name: string | null
          pd_comments: string | null
          pd_date: string | null
          pd_signature: string | null
          pd_status: string | null
          pdf_url: string | null
          permit_no: string
          pm_approver_email: string | null
          pm_approver_name: string | null
          pm_comments: string | null
          pm_date: string | null
          pm_signature: string | null
          pm_status: string | null
          pmd_coordinator_approver_email: string | null
          pmd_coordinator_approver_name: string | null
          pmd_coordinator_comments: string | null
          pmd_coordinator_date: string | null
          pmd_coordinator_signature: string | null
          pmd_coordinator_status: string | null
          request_category: string | null
          requester_email: string
          requester_id: string | null
          requester_name: string
          rework_comments: string | null
          rework_version: number | null
          sla_breached: boolean | null
          sla_deadline: string | null
          source: string
          status: Database["public"]["Enums"]["permit_status"]
          unit: string
          updated_at: string
          urgency: string | null
          verify_token: string
          work_date_from: string
          work_date_to: string
          work_description: string
          work_location: string
          work_location_id: string | null
          work_location_other: string | null
          work_time_from: string
          work_time_to: string
          work_type_id: string | null
          workflow_customized: boolean | null
          workflow_modified_at: string | null
          workflow_modified_by: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          archived_by?: string | null
          attachments?: string[] | null
          back_of_house?: boolean
          bdcr_approver_email?: string | null
          bdcr_approver_name?: string | null
          bdcr_comments?: string | null
          bdcr_date?: string | null
          bdcr_signature?: string | null
          bdcr_status?: string | null
          building_zone?: string | null
          category_details?: Json | null
          closed_by?: string | null
          closed_date?: string | null
          closing_clean_confirmed?: boolean | null
          closing_incidents?: string | null
          closing_remarks?: string | null
          contact_mobile: string
          contractor_id?: string | null
          contractor_name: string
          cr_coordinator_approver_email?: string | null
          cr_coordinator_approver_name?: string | null
          cr_coordinator_comments?: string | null
          cr_coordinator_date?: string | null
          cr_coordinator_signature?: string | null
          cr_coordinator_status?: string | null
          created_at?: string
          created_on_behalf_by?: string | null
          customer_service_approver_email?: string | null
          customer_service_approver_name?: string | null
          customer_service_comments?: string | null
          customer_service_date?: string | null
          customer_service_signature?: string | null
          customer_service_status?: string | null
          ecovert_supervisor_approver_email?: string | null
          ecovert_supervisor_approver_name?: string | null
          ecovert_supervisor_comments?: string | null
          ecovert_supervisor_date?: string | null
          ecovert_supervisor_signature?: string | null
          ecovert_supervisor_status?: string | null
          external_company_name?: string | null
          external_contact_person?: string | null
          fitout_approver_email?: string | null
          fitout_approver_name?: string | null
          fitout_comments?: string | null
          fitout_date?: string | null
          fitout_signature?: string | null
          fitout_status?: string | null
          floor: string
          fmsp_approval_approver_email?: string | null
          fmsp_approval_approver_name?: string | null
          fmsp_approval_comments?: string | null
          fmsp_approval_date?: string | null
          fmsp_approval_signature?: string | null
          fmsp_approval_status?: string | null
          head_cr_approver_email?: string | null
          head_cr_approver_name?: string | null
          head_cr_comments?: string | null
          head_cr_date?: string | null
          head_cr_signature?: string | null
          head_cr_status?: string | null
          helpdesk_approver_email?: string | null
          helpdesk_approver_name?: string | null
          helpdesk_comments?: string | null
          helpdesk_date?: string | null
          helpdesk_signature?: string | null
          helpdesk_status?: string | null
          id?: string
          is_archived?: boolean
          is_internal?: boolean | null
          it_approver_email?: string | null
          it_approver_name?: string | null
          it_comments?: string | null
          it_date?: string | null
          it_signature?: string | null
          it_status?: string | null
          mpr_approver_email?: string | null
          mpr_approver_name?: string | null
          mpr_comments?: string | null
          mpr_date?: string | null
          mpr_signature?: string | null
          mpr_status?: string | null
          parent_permit_id?: string | null
          pd_approver_email?: string | null
          pd_approver_name?: string | null
          pd_comments?: string | null
          pd_date?: string | null
          pd_signature?: string | null
          pd_status?: string | null
          pdf_url?: string | null
          permit_no: string
          pm_approver_email?: string | null
          pm_approver_name?: string | null
          pm_comments?: string | null
          pm_date?: string | null
          pm_signature?: string | null
          pm_status?: string | null
          pmd_coordinator_approver_email?: string | null
          pmd_coordinator_approver_name?: string | null
          pmd_coordinator_comments?: string | null
          pmd_coordinator_date?: string | null
          pmd_coordinator_signature?: string | null
          pmd_coordinator_status?: string | null
          request_category?: string | null
          requester_email: string
          requester_id?: string | null
          requester_name: string
          rework_comments?: string | null
          rework_version?: number | null
          sla_breached?: boolean | null
          sla_deadline?: string | null
          source?: string
          status?: Database["public"]["Enums"]["permit_status"]
          unit: string
          updated_at?: string
          urgency?: string | null
          verify_token?: string
          work_date_from: string
          work_date_to: string
          work_description: string
          work_location: string
          work_location_id?: string | null
          work_location_other?: string | null
          work_time_from: string
          work_time_to: string
          work_type_id?: string | null
          workflow_customized?: boolean | null
          workflow_modified_at?: string | null
          workflow_modified_by?: string | null
        }
        Update: {
          archived_at?: string | null
          archived_by?: string | null
          attachments?: string[] | null
          back_of_house?: boolean
          bdcr_approver_email?: string | null
          bdcr_approver_name?: string | null
          bdcr_comments?: string | null
          bdcr_date?: string | null
          bdcr_signature?: string | null
          bdcr_status?: string | null
          building_zone?: string | null
          category_details?: Json | null
          closed_by?: string | null
          closed_date?: string | null
          closing_clean_confirmed?: boolean | null
          closing_incidents?: string | null
          closing_remarks?: string | null
          contact_mobile?: string
          contractor_id?: string | null
          contractor_name?: string
          cr_coordinator_approver_email?: string | null
          cr_coordinator_approver_name?: string | null
          cr_coordinator_comments?: string | null
          cr_coordinator_date?: string | null
          cr_coordinator_signature?: string | null
          cr_coordinator_status?: string | null
          created_at?: string
          created_on_behalf_by?: string | null
          customer_service_approver_email?: string | null
          customer_service_approver_name?: string | null
          customer_service_comments?: string | null
          customer_service_date?: string | null
          customer_service_signature?: string | null
          customer_service_status?: string | null
          ecovert_supervisor_approver_email?: string | null
          ecovert_supervisor_approver_name?: string | null
          ecovert_supervisor_comments?: string | null
          ecovert_supervisor_date?: string | null
          ecovert_supervisor_signature?: string | null
          ecovert_supervisor_status?: string | null
          external_company_name?: string | null
          external_contact_person?: string | null
          fitout_approver_email?: string | null
          fitout_approver_name?: string | null
          fitout_comments?: string | null
          fitout_date?: string | null
          fitout_signature?: string | null
          fitout_status?: string | null
          floor?: string
          fmsp_approval_approver_email?: string | null
          fmsp_approval_approver_name?: string | null
          fmsp_approval_comments?: string | null
          fmsp_approval_date?: string | null
          fmsp_approval_signature?: string | null
          fmsp_approval_status?: string | null
          head_cr_approver_email?: string | null
          head_cr_approver_name?: string | null
          head_cr_comments?: string | null
          head_cr_date?: string | null
          head_cr_signature?: string | null
          head_cr_status?: string | null
          helpdesk_approver_email?: string | null
          helpdesk_approver_name?: string | null
          helpdesk_comments?: string | null
          helpdesk_date?: string | null
          helpdesk_signature?: string | null
          helpdesk_status?: string | null
          id?: string
          is_archived?: boolean
          is_internal?: boolean | null
          it_approver_email?: string | null
          it_approver_name?: string | null
          it_comments?: string | null
          it_date?: string | null
          it_signature?: string | null
          it_status?: string | null
          mpr_approver_email?: string | null
          mpr_approver_name?: string | null
          mpr_comments?: string | null
          mpr_date?: string | null
          mpr_signature?: string | null
          mpr_status?: string | null
          parent_permit_id?: string | null
          pd_approver_email?: string | null
          pd_approver_name?: string | null
          pd_comments?: string | null
          pd_date?: string | null
          pd_signature?: string | null
          pd_status?: string | null
          pdf_url?: string | null
          permit_no?: string
          pm_approver_email?: string | null
          pm_approver_name?: string | null
          pm_comments?: string | null
          pm_date?: string | null
          pm_signature?: string | null
          pm_status?: string | null
          pmd_coordinator_approver_email?: string | null
          pmd_coordinator_approver_name?: string | null
          pmd_coordinator_comments?: string | null
          pmd_coordinator_date?: string | null
          pmd_coordinator_signature?: string | null
          pmd_coordinator_status?: string | null
          request_category?: string | null
          requester_email?: string
          requester_id?: string | null
          requester_name?: string
          rework_comments?: string | null
          rework_version?: number | null
          sla_breached?: boolean | null
          sla_deadline?: string | null
          source?: string
          status?: Database["public"]["Enums"]["permit_status"]
          unit?: string
          updated_at?: string
          urgency?: string | null
          verify_token?: string
          work_date_from?: string
          work_date_to?: string
          work_description?: string
          work_location?: string
          work_location_id?: string | null
          work_location_other?: string | null
          work_time_from?: string
          work_time_to?: string
          work_type_id?: string | null
          workflow_customized?: boolean | null
          workflow_modified_at?: string | null
          workflow_modified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_permits_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "contractors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_permits_created_on_behalf_by_fkey"
            columns: ["created_on_behalf_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_permits_parent_permit_id_fkey"
            columns: ["parent_permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_permits_work_location_id_fkey"
            columns: ["work_location_id"]
            isOneToOne: false
            referencedRelation: "work_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_permits_work_type_id_fkey"
            columns: ["work_type_id"]
            isOneToOne: false
            referencedRelation: "work_types"
            referencedColumns: ["id"]
          },
        ]
      }
      work_type_step_config: {
        Row: {
          created_at: string | null
          id: string
          is_required: boolean
          work_type_id: string
          workflow_step_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          is_required: boolean
          work_type_id: string
          workflow_step_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          is_required?: boolean
          work_type_id?: string
          workflow_step_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_type_step_config_work_type_id_fkey"
            columns: ["work_type_id"]
            isOneToOne: false
            referencedRelation: "work_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_type_step_config_workflow_step_id_fkey"
            columns: ["workflow_step_id"]
            isOneToOne: false
            referencedRelation: "workflow_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      work_types: {
        Row: {
          created_at: string
          id: string
          name: string
          requires_bdcr: boolean
          requires_ecovert_supervisor: boolean | null
          requires_fitout: boolean
          requires_it: boolean
          requires_mpr: boolean
          requires_pd: boolean
          requires_pm: boolean
          requires_pmd_coordinator: boolean | null
          workflow_template_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          requires_bdcr?: boolean
          requires_ecovert_supervisor?: boolean | null
          requires_fitout?: boolean
          requires_it?: boolean
          requires_mpr?: boolean
          requires_pd?: boolean
          requires_pm?: boolean
          requires_pmd_coordinator?: boolean | null
          workflow_template_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          requires_bdcr?: boolean
          requires_ecovert_supervisor?: boolean | null
          requires_fitout?: boolean
          requires_it?: boolean
          requires_mpr?: boolean
          requires_pd?: boolean
          requires_pm?: boolean
          requires_pmd_coordinator?: boolean | null
          workflow_template_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_types_workflow_template_id_fkey"
            columns: ["workflow_template_id"]
            isOneToOne: false
            referencedRelation: "workflow_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_steps: {
        Row: {
          can_be_skipped: boolean | null
          created_at: string | null
          id: string
          is_required_default: boolean | null
          role_id: string
          step_name: string | null
          step_order: number
          updated_at: string | null
          workflow_template_id: string
        }
        ComputedFields: never
        Insert: {
          can_be_skipped?: boolean | null
          created_at?: string | null
          id?: string
          is_required_default?: boolean | null
          role_id: string
          step_name?: string | null
          step_order: number
          updated_at?: string | null
          workflow_template_id: string
        }
        Update: {
          can_be_skipped?: boolean | null
          created_at?: string | null
          id?: string
          is_required_default?: boolean | null
          role_id?: string
          step_name?: string | null
          step_order?: number
          updated_at?: string | null
          workflow_template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_steps_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "approver_setup_audit"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "workflow_steps_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "workflow_steps_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_steps_workflow_template_id_fkey"
            columns: ["workflow_template_id"]
            isOneToOne: false
            referencedRelation: "workflow_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_template_versions: {
        Row: {
          id: string
          name: string
          notes: string | null
          published_at: string
          published_by: string | null
          steps_snapshot: NonNullable<Json>
          version: number
          workflow_template_id: string
          workflow_type: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          notes?: string | null
          published_at?: string
          published_by?: string | null
          steps_snapshot: NonNullable<Json>
          version: number
          workflow_template_id: string
          workflow_type: string
        }
        Update: {
          id?: string
          name?: string
          notes?: string | null
          published_at?: string
          published_by?: string | null
          steps_snapshot?: NonNullable<Json>
          version?: number
          workflow_template_id?: string
          workflow_type?: string
        }
        Relationships: []
      }
      workflow_templates: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          is_default: boolean | null
          name: string
          published_at: string | null
          published_by: string | null
          updated_at: string | null
          version: number
          workflow_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_default?: boolean | null
          name: string
          published_at?: string | null
          published_by?: string | null
          updated_at?: string | null
          version?: number
          workflow_type: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_default?: boolean | null
          name?: string
          published_at?: string | null
          published_by?: string | null
          updated_at?: string | null
          version?: number
          workflow_type?: string
        }
        Relationships: []
      }
      wp_approval_cc_recipients: {
        Row: {
          added_by: string | null
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      approver_setup_audit: {
        Row: {
          pending_permit_count: number | null
          role_active: boolean | null
          role_id: string | null
          role_label: string | null
          role_name: string | null
          status: string | null
          user_count: number | null
          workflow_step_count: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      gate_pass_active_approvers: {
        Row: {
          gate_pass_id: string | null
          has_high_value_asset: boolean | null
          pass_created_at: string | null
          pass_no: string | null
          pass_status: string | null
          pass_type: string | null
          pass_updated_at: string | null
          requester_id: string | null
          requester_name: string | null
          role_id: string | null
          role_name: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      gate_pass_pending_approvals: {
        Row: {
          approved_at: string | null
          approver_email: string | null
          approver_name: string | null
          approver_user_id: string | null
          auth_method: string | null
          comments: string | null
          created_at: string | null
          device_info: Json | null
          extra: Json | null
          gate_pass_id: string | null
          has_high_value_asset: boolean | null
          id: string | null
          ip_address: string | null
          pass_no: string | null
          pass_status: string | null
          pass_type: string | null
          requester_name: string | null
          role_id: string | null
          role_name: string | null
          signature: string | null
          signature_hash: string | null
          status: string | null
          updated_at: string | null
          user_agent: string | null
          webauthn_credential_id: string | null
          workflow_step_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "gate_pass_approvals_gate_pass_id_fkey"
            columns: ["gate_pass_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["gate_pass_id"]
          },
          {
            foreignKeyName: "gate_pass_approvals_gate_pass_id_fkey"
            columns: ["gate_pass_id"]
            isOneToOne: false
            referencedRelation: "gate_passes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gate_pass_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "approver_setup_audit"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "gate_pass_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "gate_pass_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gate_pass_approvals_webauthn_credential_id_fkey"
            columns: ["webauthn_credential_id"]
            isOneToOne: false
            referencedRelation: "webauthn_credentials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gate_pass_approvals_workflow_step_id_fkey"
            columns: ["workflow_step_id"]
            isOneToOne: false
            referencedRelation: "workflow_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      permit_active_approvers: {
        Row: {
          approval_id: string | null
          contractor_name: string | null
          created_at: string | null
          is_archived: boolean | null
          permit_created_at: string | null
          permit_id: string | null
          permit_no: string | null
          permit_status: Database["public"]["Enums"]["permit_status"] | null
          permit_updated_at: string | null
          requester_email: string | null
          requester_id: string | null
          requester_name: string | null
          role_id: string | null
          role_name: string | null
          sla_breached: boolean | null
          sla_deadline: string | null
          status: string | null
          updated_at: string | null
          urgency: string | null
          work_date_from: string | null
          work_date_to: string | null
          work_description: string | null
          work_location: string | null
          work_type_id: string | null
          workflow_step_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "permit_approvals_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permit_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "approver_setup_audit"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "permit_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "permit_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permit_approvals_workflow_step_id_fkey"
            columns: ["workflow_step_id"]
            isOneToOne: false
            referencedRelation: "workflow_steps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_permits_work_type_id_fkey"
            columns: ["work_type_id"]
            isOneToOne: false
            referencedRelation: "work_types"
            referencedColumns: ["id"]
          },
        ]
      }
      permit_pending_approvals: {
        Row: {
          approved_at: string | null
          approver_email: string | null
          approver_name: string | null
          approver_user_id: string | null
          auth_method: string | null
          comments: string | null
          created_at: string | null
          device_info: Json | null
          id: string | null
          ip_address: string | null
          permit_id: string | null
          permit_no: string | null
          permit_status: Database["public"]["Enums"]["permit_status"] | null
          requester_name: string | null
          role_id: string | null
          role_name: string | null
          signature: string | null
          signature_hash: string | null
          sla_deadline: string | null
          status: string | null
          updated_at: string | null
          urgency: string | null
          user_agent: string | null
          webauthn_credential_id: string | null
          workflow_step_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "permit_approvals_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "work_permits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permit_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "approver_setup_audit"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "permit_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "gate_pass_active_approvers"
            referencedColumns: ["role_id"]
          },
          {
            foreignKeyName: "permit_approvals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permit_approvals_webauthn_credential_id_fkey"
            columns: ["webauthn_credential_id"]
            isOneToOne: false
            referencedRelation: "webauthn_credentials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permit_approvals_workflow_step_id_fkey"
            columns: ["workflow_step_id"]
            isOneToOne: false
            referencedRelation: "workflow_steps"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _ensure_permit_pending_approvals_internal: {
        Args: { p_permit_id: string }
        Returns: number
      }
      active_delegation_for: {
        Args: { p_delegator: string; p_role_id: string }
        Returns: string
      }
      active_forward_for: {
        Args: { p_permit_id: string; p_role_id: string }
        Returns: string
      }
      approver_pending_digest: {
        Args: Record<PropertyKey, never>
        Returns: {
          approver_id: string
          contractor_name: string
          created_at: string
          email: string
          full_name: string
          permit_id: string
          permit_no: string
          requester_name: string
          role_label: string
          sla_breached: boolean
          sla_deadline: string
          status: string
          urgency: string
          work_location: string
        }[]
      }
      authorize_gate_pass_approval: {
        Args: { p_gate_pass_id: string; p_role_name: string; p_user: string }
        Returns: boolean
      }
      authorize_permit_approval:
        | {
            Args: { p_permit_id: string; p_role_name: string; p_user: string }
            Returns: Json
          }
        | { Args: { p_role_name: string; p_user: string }; Returns: Json }
      can_approve_amendment: { Args: { p_user: string }; Returns: boolean }
      can_submit_on_behalf: { Args: { p_user: string }; Returns: boolean }
      cancel_additional_approval: {
        Args: { p_adhoc_id: string }
        Returns: undefined
      }
      cleanup_expired_webauthn_challenges: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      compute_sla_deadline: {
        Args: { _from?: string; _urgency: string; _work_type_id: string }
        Returns: string
      }
      contractor_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          contact_person: string
          created_at: string
          email: string
          gp_count: number
          id: string
          last_used: string
          name: string
          phone: string
          tenant_count: number
          trade: string
          wp_count: number
        }[]
      }
      contractor_tenants: {
        Args: { p_contractor_id: string }
        Returns: {
          company: string
          last_used_at: string
          tenant_id: string
          tenant_name: string
          usage_count: number
        }[]
      }
      current_user_account_status: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      ensure_pending_status_for_role: {
        Args: { role_name: string }
        Returns: undefined
      }
      ensure_permit_pending_approvals: {
        Args: { p_permit_id: string }
        Returns: number
      }
      forward_permit_to_role: {
        Args: {
          p_permit_id: string
          p_reason?: string
          p_target_role_name: string
        }
        Returns: Json
      }
      forward_permit_to_user: {
        Args: { p_permit_id: string; p_reason?: string; p_user_id: string }
        Returns: Json
      }
      get_delegation_origin: {
        Args: { acting_role_name: string; acting_user_id: string }
        Returns: string
      }
      get_emails_for_role: { Args: { p_role_name: string }; Returns: Json }
      get_forward_origin: {
        Args: {
          acting_role_name: string
          acting_user_id: string
          p_permit_id: string
        }
        Returns: string
      }
      get_gate_pass_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_action_role: { Args: { p_permit_id: string }; Returns: string }
      get_my_effective_roles: {
        Args: Record<PropertyKey, never>
        Returns: {
          role_name: string
        }[]
      }
      get_my_gate_pass_inbox: {
        Args: Record<PropertyKey, never>
        Returns: {
          gate_pass_id: string
          pass_created_at: string
        }[]
      }
      get_my_inbox_permits: {
        Args: Record<PropertyKey, never>
        Returns: {
          permit_id: string
          sla_deadline: string
        }[]
      }
      get_my_permissions: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      get_pending_status_for_role: {
        Args: { role_name: string }
        Returns: string
      }
      get_permit_adhoc_approvals: {
        Args: { p_permit_id: string }
        Returns: {
          approved_at: string
          auth_method: string
          comments: string
          created_at: string
          id: string
          permit_id: string
          request_note: string
          requested_by_name: string
          requested_by_role: string
          requested_by_user_id: string
          signature: string
          status: string
          target_name: string
          target_role: string
          target_role_label: string
          target_user_id: string
        }[]
      }
      get_public_permit_status: {
        Args: { _permit_no: string }
        Returns: {
          is_archived: boolean
          permit_no: string
          status: string
          work_date_from: string
          work_date_to: string
        }[]
      }
      get_request_category_work_types: {
        Args: Record<PropertyKey, never>
        Returns: {
          request_category: string
          work_type_id: string
          work_type_name: string
        }[]
      }
      get_user_activation_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          activated: boolean
          id: string
          invitation_sent_at: string
          invite_expired: boolean
          last_sign_in_at: string
        }[]
      }
      get_user_department: { Args: { p_user: string }; Returns: string }
      get_work_permit_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_approver: { Args: { _user_id: string }; Returns: boolean }
      is_gate_pass_approver: { Args: { _user_id: string }; Returns: boolean }
      is_non_tenant_staff: { Args: { p_user: string }; Returns: boolean }
      is_tenant_only: { Args: { p_user: string }; Returns: boolean }
      is_tenant_user: { Args: { _user_id: string }; Returns: boolean }
      list_adhoc_approver_candidates: {
        Args: { p_permit_id: string }
        Returns: {
          email: string
          full_name: string
          role_label: string
          role_name: string
          user_id: string
        }[]
      }
      list_companies: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
          user_count: number
        }[]
      }
      list_delegatable_employees: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          full_name: string
          id: string
        }[]
      }
      list_onbehalf_tenants: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_name: string
          email: string
          floor: string
          full_name: string
          id: string
          is_vip: boolean
          unit: string
        }[]
      }
      list_work_types_for_caller: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          name: string
          requires_bdcr: boolean
          requires_ecovert_supervisor: boolean | null
          requires_fitout: boolean
          requires_it: boolean
          requires_mpr: boolean
          requires_pd: boolean
          requires_pm: boolean
          requires_pmd_coordinator: boolean | null
          workflow_template_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "work_types"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_work_types_with_scope: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          is_internal: boolean
          name: string
        }[]
      }
      next_gate_pass_number: { Args: { target_date: string }; Returns: string }
      next_gate_pass_number_today: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_permit_number: { Args: { target_date: string }; Returns: string }
      next_permit_number_today: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      notify_gate_pass_active_approvers: {
        Args: { p_gate_pass_id: string; p_notification_type?: string }
        Returns: Json
      }
      notify_pending_approvers_backfill: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      notify_permit_active_approvers: {
        Args: { p_notification_type?: string; p_permit_id: string }
        Returns: Json
      }
      permit_notification_diagnostic: {
        Args: { p_permit_id: string }
        Returns: Json
      }
      reassign_all_active_permits: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      reassign_permit_approvals: {
        Args: { p_permit_id: string }
        Returns: Json
      }
      reconcile_gate_pass_approvals: {
        Args: { _gate_pass_id: string }
        Returns: undefined
      }
      reconcile_permit_approvals: {
        Args: { _permit_id: string }
        Returns: undefined
      }
      request_additional_approval: {
        Args: { p_note?: string; p_permit_id: string; p_target_user_id: string }
        Returns: string
      }
      resolve_user_email: { Args: { p_user_id: string }; Returns: string }
      same_company: {
        Args: { _user_a: string; _user_b: string }
        Returns: boolean
      }
      self_profile_privileged_fields_unchanged: {
        Args: {
          p_account_status: string
          p_actor_type: string
          p_company_id: string
          p_company_name: string
          p_department_id: string
          p_id: string
          p_is_active: boolean
          p_is_vip: boolean
        }
        Returns: boolean
      }
      set_tenant_vip: {
        Args: { p_is_vip: boolean; p_tenant: string }
        Returns: undefined
      }
      sync_profile_emails_from_auth: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      upsert_contractor: {
        Args: {
          p_contact_person?: string
          p_email?: string
          p_name: string
          p_phone?: string
          p_tenant_id?: string
          p_trade?: string
        }
        Returns: string
      }
      work_type_is_internal: {
        Args: { p_work_type_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role:
        | "tenant"
        | "helpdesk"
        | "pm"
        | "pd"
        | "bdcr"
        | "mpr"
        | "it"
        | "fitout"
        | "soft_facilities"
        | "hard_facilities"
        | "pm_service"
        | "admin"
        | "ecovert_supervisor"
        | "pmd_coordinator"
      document_category: "civil_id" | "driving_license" | "other"
      extraction_status:
        | "pending"
        | "processing"
        | "success"
        | "failed"
        | "skipped"
      permit_status:
        | "draft"
        | "submitted"
        | "under_review"
        | "rework_needed"
        | "pending_pm"
        | "pending_pd"
        | "pending_bdcr"
        | "pending_mpr"
        | "pending_it"
        | "pending_fitout"
        | "pending_soft_facilities"
        | "pending_hard_facilities"
        | "pending_pm_service"
        | "approved"
        | "rejected"
        | "closed"
        | "cancelled"
        | "pending_customer_service"
        | "pending_cr_coordinator"
        | "pending_head_cr"
        | "pending_fmsp_approval"
        | "pending_pmd_coordinator"
        | "pending_ecovert_supervisor"
        | "superseded"
        | "pending_admin"
        | "pending_al_hamra_customer_service"
        | "pending_coordinator‑_client_relations"
        | "pending_head_of_client_relations_&_leasing_support"
        | "pending_coordinator‑_property_management_department"
        | "pending_head_of_health_safety_&_security"
        | "pending_head_of_mep_engineering"
        | "pending_ecovert_approver"
        | "pending_tenant"
        | "pending_ecovert_helpdesk-security"
        | "pending_head_of_fit_out_unit"
        | "pending_head_of_civil"
        | "pending_bdcr_manager"
        | "pending_head_of_marketing"
        | "pending_on_behalf_requester"
        | "pending_head_of_ict"
        | "pending_hra_head"
        | "pending_al_hamra_internal_team"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "tenant",
        "helpdesk",
        "pm",
        "pd",
        "bdcr",
        "mpr",
        "it",
        "fitout",
        "soft_facilities",
        "hard_facilities",
        "pm_service",
        "admin",
        "ecovert_supervisor",
        "pmd_coordinator",
      ],
      document_category: ["civil_id", "driving_license", "other"],
      extraction_status: [
        "pending",
        "processing",
        "success",
        "failed",
        "skipped",
      ],
      permit_status: [
        "draft",
        "submitted",
        "under_review",
        "rework_needed",
        "pending_pm",
        "pending_pd",
        "pending_bdcr",
        "pending_mpr",
        "pending_it",
        "pending_fitout",
        "pending_soft_facilities",
        "pending_hard_facilities",
        "pending_pm_service",
        "approved",
        "rejected",
        "closed",
        "cancelled",
        "pending_customer_service",
        "pending_cr_coordinator",
        "pending_head_cr",
        "pending_fmsp_approval",
        "pending_pmd_coordinator",
        "pending_ecovert_supervisor",
        "superseded",
        "pending_admin",
        "pending_al_hamra_customer_service",
        "pending_coordinator‑_client_relations",
        "pending_head_of_client_relations_&_leasing_support",
        "pending_coordinator‑_property_management_department",
        "pending_head_of_health_safety_&_security",
        "pending_head_of_mep_engineering",
        "pending_ecovert_approver",
        "pending_tenant",
        "pending_ecovert_helpdesk-security",
        "pending_head_of_fit_out_unit",
        "pending_head_of_civil",
        "pending_bdcr_manager",
        "pending_head_of_marketing",
        "pending_on_behalf_requester",
        "pending_head_of_ict",
        "pending_hra_head",
        "pending_al_hamra_internal_team",
      ],
    },
  },
} as const
