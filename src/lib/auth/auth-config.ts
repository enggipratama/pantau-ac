/**
 * Whether this app's own Better Auth session should protect requests.
 * External identity providers are optional and must not control this flag.
 */
export function isAuthConfigured(authDisabled: boolean, emailAndPasswordEnabled: boolean): boolean {
  return !authDisabled && emailAndPasswordEnabled;
}
