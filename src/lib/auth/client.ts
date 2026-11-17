import { createAuthClient } from "better-auth/react";
import { runSignOut } from "../../../scripts/sign-out-plan.mjs";

/**
 * Better Auth client for this React SPA (browser-side).
 *
 * Email/password sign-in talks to this app's own `/api/auth/*` endpoint. In the
 * live preview, the iframe has partitioned cookies, so `login.tsx` stores the
 * session token returned by the sign-in response and this client attaches it to
 * subsequent Better Auth requests. Deployed apps continue to use same-origin
 * cookies.
 *
 * To sign out call `signOut()` below, NOT `authClient.signOut()`: the raw call
 * leaves the preview bearer token in place, and `onRequest` keeps re-attaching
 * it, so the visitor stays signed in.
 */
export const authClient = createAuthClient({
  fetchOptions: {
    onRequest(ctx) {
      const token = getBearerToken();
      if (token) ctx.headers.set("Authorization", `Bearer ${token}`);
      return ctx;
    },
  },
});

/** True when sign-in UI should be shown. */
export const authEnabled = import.meta.env.VITE_AUTH_ENABLED !== "false";

// The live-preview iframe has partitioned cookies, so its session rides in
// sessionStorage and is attached to Better Auth/server-function requests.
const BEARER_KEY = "grok-auth.bearer-token";

/** The stored preview bearer token, or null. */
export function getBearerToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(BEARER_KEY);
  } catch {
    return null;
  }
}

function setBearerToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) window.sessionStorage.setItem(BEARER_KEY, token);
    else window.sessionStorage.removeItem(BEARER_KEY);
  } catch {
    /* storage unavailable — ignore */
  }
}

function inLivePreview(): boolean {
  return typeof window !== "undefined" && window.location.hostname.endsWith(".grok-sandbox.com");
}

/**
 * Sign out of this app's local session, clear the preview token, then redirect.
 *
 * Use this, never `authClient.signOut()`: see the note on `authClient` above.
 * In the live preview, clearing the bearer is sufficient; in deployed apps the
 * server must confirm that it cleared the HttpOnly session cookie.
 */
export async function signOut(redirectTo = "/"): Promise<void> {
  await runSignOut({
    livePreview: inLivePreview(),
    hasBearer: Boolean(getBearerToken()),
    requestSignOut: async () => {
      const { error } = await authClient.signOut();
      if (error) throw new Error(error.message ?? "Sign-out failed");
    },
    clearToken: () => setBearerToken(null),
    redirect: () => {
      window.location.href = redirectTo;
    },
  });
}
