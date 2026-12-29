import { createMiddleware } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";

/**
 * Access model (multi-site):
 *
 * - Every page and every server function needs a signed-in, ACTIVE account
 *   (`signedIn`: 401 "Unauthorized" when signed out). Only /login, the
 *   password-reset pages, /api/auth/*, /api/brand/* and /api/health are public.
 * - What the account may do is decided per call inside the handler by
 *   `requireSite` / `requireSuperAdmin` / `requireCompare` / `requireViewer`
 *   (`access.server.ts`): 403 "Forbidden" for another site, a read-only role
 *   writing, or a non-super-admin in Pengaturan. The UI only hides buttons.
 */
export const signedIn = createMiddleware({ type: "function" })
  .middleware([authMiddleware])
  .server(async ({ next, context }) => next({ context: { userId: context.userId } }));

/** Error message → kind, for forms on the client. */
export function authErrorKind(err: unknown): "unauthorized" | "forbidden" | "password_change" | null {
  const message = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  if (message === "Unauthorized") return "unauthorized";
  if (message === "Forbidden") return "forbidden";
  if (message === "PasswordChangeRequired") return "password_change";
  return null;
}

/**
 * Optional identity (never throws): `viewerId` is the verified user id, or null
 * when signed out / the session is invalid. Used only by the app-context call
 * that decides between "go to /login" and "open the app".
 */
export const optionalUser = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    const { getBearerToken } = await import("./auth/client");
    return next({ sendContext: { bearerToken: getBearerToken() ?? undefined } });
  })
  .server(async ({ next, context }) => {
    const {setResponseHeader}=await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control","private, no-store");
    let viewerId: string | null = null;
    try {
      const { requireUserId } = await import("./auth/verify.server");
      viewerId = await requireUserId(context.bearerToken);
    } catch {
      viewerId = null;
    }
    return next({ context: { viewerId } });
  });
