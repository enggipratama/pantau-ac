import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { LogoMark } from "@/components/logo-menu";
import { Field, fieldClass } from "@/components/ui";
import { btnGhost, btnSecondary } from "@/lib/button-style";
import { Button } from "@/components/button";
import { Alert } from "@/components/alert";
import { getRole, getSignUpStatus } from "@/lib/api";
import { authClient, signOut } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

type LoginSearch = { denied?: 1; next?: string };

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): LoginSearch => {
    const out: LoginSearch = {};
    if (search.denied === 1 || search.denied === "1") out.denied = 1;
    if (typeof search.next === "string" && search.next.startsWith("/") && !search.next.startsWith("//")) out.next = search.next;
    return out;
  },
  head: () => ({ meta: [{ title: "Masuk · Pantau AC" }] }),
  component: Login,
});

/** Same storage key the template auth client reads (live preview only). */
const PREVIEW_BEARER_KEY = "grok-auth.bearer-token";

function keepPreviewToken(response: Response) {
  if (typeof window === "undefined" || !window.location.hostname.endsWith(".grok-sandbox.com")) return;
  const token = response.headers.get("set-auth-token");
  if (!token) return;
  try {
    window.sessionStorage.setItem(PREVIEW_BEARER_KEY, token);
  } catch {
    /* storage unavailable */
  }
}

const AUTH_ERRORS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "Email atau kata sandi salah.",
  USER_ALREADY_EXISTS: "Email itu sudah terdaftar. Pakai Masuk.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Email itu sudah terdaftar. Pakai Masuk.",
  PASSWORD_TOO_SHORT: "Kata sandi minimal 8 karakter.",
  PASSWORD_TOO_LONG: "Kata sandi terlalu panjang.",
  INVALID_EMAIL: "Format email tidak benar.",
  SIGN_UP_CLOSED: "Pendaftaran ditutup. Minta admin menambahkan email Anda.",
};

function authError(error: { code?: string; message?: string; status?: number } | null | undefined): string {
  if (!error) return "Tidak bisa masuk. Coba lagi.";
  if (error.code && AUTH_ERRORS[error.code]) return AUTH_ERRORS[error.code];
  if (error.status === 403) return AUTH_ERRORS.SIGN_UP_CLOSED;
  if (error.status === 429) return "Terlalu banyak percobaan. Tunggu sebentar.";
  return "Tidak bisa masuk. Periksa email dan kata sandi.";
}

function Login() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { user, isPending } = useCurrentUserState();
  const [mode, setMode] = useState<"masuk" | "daftar">("masuk");
  const [signUp, setSignUp] = useState<{ mode: "allowlist" | "first-account"; open: boolean } | null>(null);
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const target = search.next ?? "/";
  // True while this form signs in and decides where to go, so the
  // "already signed in" redirect below does not race it.
  const submitting = useRef(false);

  useEffect(() => {
    let alive = true;
    getSignUpStatus()
      .then((status) => {
        if (!alive) return;
        setSignUp(status);
        if (status.mode === "first-account" && status.open) setMode("daftar");
      })
      .catch(() => alive && setSignUp(null));
    return () => {
      alive = false;
    };
  }, []);

  // Already signed in (e.g. a hard reload landed here): go back into the app,
  // unless the app just refused this account.
  useEffect(() => {
    if (!isPending && user && !search.denied && !submitting.current) void navigate({ to: target });
  }, [isPending, user, search.denied, target, navigate]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    submitting.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const result =
        mode === "masuk"
          ? await authClient.signIn.email({ email: email.trim(), password }, { onSuccess: (ctx) => keepPreviewToken(ctx.response) })
          : await authClient.signUp.email(
              { email: email.trim(), password, name: nama.trim() || email.trim().split("@")[0] },
              { onSuccess: (ctx) => keepPreviewToken(ctx.response) },
            );
      if (result.error) {
        submitting.current = false;
        setMessage(authError(result.error));
        return;
      }
      // Signed in but not an admin: say so instead of silently showing guest view.
      const who = await getRole().catch(() => null);
      window.location.href = who && who.role !== "admin" ? "/login?denied=1" : target;
    } catch {
      submitting.current = false;
      setMessage("Tidak bisa terhubung. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  const canSignUp = signUp?.open ?? false;
  const denied = Boolean(search.denied && user);

  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-5 flex items-center gap-3">
          <LogoMark />
          <div>
            <h1 className="text-xl font-semibold">Pantau AC · Admin</h1>
            <p className="text-sm text-muted">Umur pakai komponen AC alat berat</p>
          </div>
        </div>

        <section className="rounded-xl border border-line bg-card p-5">
          {denied ? (
            <div className="space-y-3">
              <h2 className="text-base font-semibold">Akun ini bukan admin</h2>
              <p className="text-sm text-pretty text-muted">
                {user?.primaryEmail ? <span className="font-mono text-ink">{user.primaryEmail}</span> : "Akun ini"} sudah masuk, tetapi tidak
                punya hak mengubah data. Data tetap bisa dilihat tanpa login. Minta pemilik menambahkan email ini, lalu masuk lagi.
              </p>
              <button type="button" className={`${btnSecondary} w-full`} onClick={() => void signOut("/").catch(() => undefined)}>
                Keluar dan ganti akun
              </button>
            </div>
          ) : (
            <form className="space-y-3" onSubmit={(event) => void submit(event)}>
              <h2 className="text-base font-semibold">{mode === "masuk" ? "Masuk" : signUp?.mode === "first-account" ? "Buat akun pemilik" : "Daftar"}</h2>
              {mode === "daftar" && signUp?.mode === "first-account" ? (
                <p className="text-sm text-pretty text-muted">Belum ada akun. Akun pertama yang dibuat di sini menjadi satu-satunya yang bisa membuka data.</p>
              ) : null}
              {mode === "daftar" && signUp?.mode === "allowlist" ? (
                <p className="text-sm text-pretty text-muted">Hanya email yang sudah diizinkan admin yang bisa mendaftar.</p>
              ) : null}
              {mode === "daftar" ? (
                <Field label="Nama">
                  <input className={fieldClass} value={nama} autoComplete="name" onChange={(event) => setNama(event.target.value)} />
                </Field>
              ) : null}
              <Field label="Email">
                <input
                  className={fieldClass}
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </Field>
              <Field label="Kata sandi">
                <input
                  className={fieldClass}
                  type="password"
                  required
                  minLength={8}
                  autoComplete={mode === "masuk" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </Field>
              {message ? (
                <Alert tone="danger" title={mode === "masuk" ? "Belum bisa masuk" : "Akun belum dibuat"}>
                  {message}
                </Alert>
              ) : null}
              <Button type="submit" variant="primary" full loading={busy} loadingText="Sebentar…">
                {mode === "masuk" ? "Masuk" : "Buat akun"}
              </Button>
              {canSignUp ? (
                <button
                  type="button"
                  className={`${btnGhost} w-full`}
                  onClick={() => {
                    setMode(mode === "masuk" ? "daftar" : "masuk");
                    setMessage(null);
                  }}
                >
                  {mode === "masuk" ? "Belum punya akun? Daftar" : "Sudah punya akun? Masuk"}
                </button>
              ) : null}
            </form>
          )}
        </section>
        <p className="mt-4 text-center text-sm text-muted">
          Login hanya untuk admin yang mengubah data.{" "}
          <Link to="/" className="text-steel underline underline-offset-4">
            Lihat data tanpa login
          </Link>
        </p>
      </div>
    </main>
  );
}
