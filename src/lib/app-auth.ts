import { createMiddleware } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";

/**
 * Roles in Pantau AC:
 *
 * - GUEST: anyone, no sign-in. May READ (dashboard, daftar, HM, tren, unit,
 *   panduan, unduh Excel). Read server functions carry no auth middleware.
 * - ADMIN: signed in AND allowed (`ALLOWED_EMAILS`, or the first-account owner;
 *   see `access.server.ts`). Every server function that CHANGES data uses
 *   `adminAuth`: 401 "Unauthorized" when signed out, 403 "Forbidden" when the
 *   account is not an admin. Enforced on the server, the UI only hides buttons.
 */
export const adminAuth = createMiddleware({ type: "function" })
  .middleware([authMiddleware])
  .server(async ({ next, context }) => {
    const { assertMember } = await import("./access.server");
    await assertMember(context.userId);
    return next({ context: { userId: context.userId } });
  });

/**
 * Optional identity for public reads: never throws. `viewerId` is the verified
 * user id, or null for a guest (or an invalid/expired session).
 */
export const viewerAuth = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    const { getBearerToken } = await import("./auth/client");
    return next({ sendContext: { bearerToken: getBearerToken() ?? undefined } });
  })
  .server(async ({ next, context }) => {
    let viewerId: string | null = null;
    try {
      const { requireUserId } = await import("./auth/verify.server");
      viewerId = await requireUserId(context.bearerToken);
    } catch {
      viewerId = null;
    }
    return next({ context: { viewerId } });
  });

/** Error message → kind, for forms on the client. */
export function authErrorKind(err: unknown): "unauthorized" | "forbidden" | null {
  const message = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  if (message === "Unauthorized") return "unauthorized";
  if (message === "Forbidden") return "forbidden";
  return null;
}
