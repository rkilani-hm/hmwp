import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { SESSION_ENDED_MESSAGE, throwIfSessionEnded } from '@/lib/session';
import { toast } from 'sonner';
import { parseEdgeFunctionError } from '@/utils/edgeFunctionErrors';

interface ResendNotificationResult {
  success: boolean;
  message: string;
  details: {
    inAppNotifications: number;
    pushNotifications: number;
    emailNotifications: number;
    targetRole: string;
  };
}

export function useResendNotification() {
  return useMutation({
    mutationFn: async (permitId: string): Promise<ResendNotificationResult> => {
      const { data, error } = await supabase.functions.invoke('resend-approval-notification', {
        body: { permitId },
      });

      if (error) {
        await throwIfSessionEnded(error.context?.status);
        const userFriendlyMessage = parseEdgeFunctionError(error, data);
        throw new Error(userFriendlyMessage);
      }

      if (data?.error) {
        throw new Error(data.error);
      }

      return data as ResendNotificationResult;
    },
    onSuccess: (data) => {
      toast.success(data.message, {
        description: `In-app: ${data.details.inAppNotifications}, Email: ${data.details.emailNotifications}`,
      });
    },
    onError: (error: Error) => {
      if (error.message === SESSION_ENDED_MESSAGE) return; // already shown
      toast.error('Failed to resend notifications', {
        description: error.message,
      });
    },
  });
}
