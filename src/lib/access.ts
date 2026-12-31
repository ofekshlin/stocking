/**
 * Where to send a visitor of an app page, based on their session.
 * Signed-out visitors go to the login page; signed-in users without a household go to onboarding.
 * Returns null when the page can be shown.
 */
export function appAccessRedirect(state: { signedIn: boolean; hasHousehold: boolean }): "/login" | "/onboarding" | null {
  if (!state.signedIn) return "/login";
  if (!state.hasHousehold) return "/onboarding";
  return null;
}
