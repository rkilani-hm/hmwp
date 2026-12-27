/**
 * Which of a permit's CURRENTLY ACTIVE roles may this user act as?
 *
 * Returns null when it is not the user's turn, so it answers both "show the
 * Approve button?" and "which role do we submit?" from one place.
 *
 * `actionRole` (from get_my_action_role) covers forwarded/delegated users who
 * don't hold the step's role. It is only honoured while that role is still
 * active: the two values come from separate cached queries, and trusting a
 * stale actionRole kept the Approve button on screen after the user's step was
 * already approved, so they approved again and got an error.
 */
export function resolveActingRole(
  activeRoleNames: readonly string[],
  userRoles: readonly string[],
  actionRole: string | null | undefined,
): string | null {
  const heldRole = activeRoleNames.find((name) => userRoles.includes(name));
  if (heldRole) return heldRole;
  if (actionRole && activeRoleNames.includes(actionRole)) return actionRole;
  return null;
}
