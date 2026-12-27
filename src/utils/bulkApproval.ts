import type { AuthPayload } from '@/components/SecureApprovalDialog';

/**
 * The credentials to submit for one permit of a bulk approval. A password is
 * reused as is; a fingerprint check has a separate single-use challenge per
 * permit, and the server refuses any other.
 */
export function authForPermit(auth: AuthPayload, permitId: string): AuthPayload {
  if (auth.authMethod === 'password') return auth;
  const challengeId = auth.webauthn.challengeIds?.[permitId];
  if (!challengeId) throw new Error('This permit was not covered by the fingerprint check.');
  return { authMethod: 'webauthn', webauthn: { challengeId, assertion: auth.webauthn.assertion } };
}
