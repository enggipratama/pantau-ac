/**
 * Pure access rules (no database), shared by `access.server.ts` and the tests.
 * ADMIN = signed in and allowed; everyone else is a read-only GUEST.
 */
export function parseAllowedEmails(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(/[\s,;]+/)
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.includes("@"));
}

/** Allowlist set: email must be on it. Otherwise: only the first-account owner. */
export function isAdminUser(input: { allowlist: string[]; userId: string; email: string | null; ownerId: string | null }): boolean {
  if (input.allowlist.length > 0) {
    const email = input.email?.trim().toLowerCase();
    return Boolean(email && input.allowlist.includes(email));
  }
  return input.ownerId !== null && input.ownerId === input.userId;
}

/** Email+password sign-up: allowlisted emails only, or nobody once an owner exists. */
export function isSignUpAllowed(input: { allowlist: string[]; email: string; ownerExists: boolean }): boolean {
  if (input.allowlist.length > 0) return input.allowlist.includes(input.email.trim().toLowerCase());
  return !input.ownerExists;
}
