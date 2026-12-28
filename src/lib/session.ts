import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export const SESSION_ENDED_MESSAGE = 'Your session has ended. Please sign in again to continue.';

/**
 * Asks the server whether this browser's login still exists. It can end while
 * the page still looks signed in, for example after a password reset: data
 * keeps loading until the access token expires, but edge functions refuse it.
 *
 * When the login is gone supabase-js clears it here, which makes ProtectedRoute
 * open the sign-in page. A network problem does not count as ended.
 */
export async function sessionHasEnded(): Promise<boolean> {
  const { error } = await supabase.auth.getUser();
  if (!error) return false;
  const { data: { session } } = await supabase.auth.getSession();
  if (session) return false;
  toast.error(SESSION_ENDED_MESSAGE, { id: SESSION_ENDED_MESSAGE });
  return true;
}

/**
 * Call when an edge function fails. A 401 can also mean a wrong password, so
 * the server is asked before telling the user to sign in again.
 */
export async function throwIfSessionEnded(status: number | undefined): Promise<void> {
  if (status === 401 && await sessionHasEnded()) throw new Error(SESSION_ENDED_MESSAGE);
}
