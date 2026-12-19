import { LoadingScreen } from "@/components/app-loading";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Field } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { btnGhost } from "@/lib/button-style";
import { Button } from "@/components/button";
import { Alert } from "@/components/alert";
import { AuthFrame } from "@/components/auth-frame";
import { useBranding } from "@/lib/brand-hooks";
import { getSignUpStatus } from "@/lib/api";
import { authClient } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { pageTitle } from "@/lib/page-title";

type LoginSearch = { next?: string; inactive?: 1; reset?: 1 };

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): LoginSearch => {
    const out: LoginSearch = {};
    if (typeof search.next === "string" && search.next.startsWith("/") && !search.next.startsWith("//")) out.next = search.next;
    if (search.inactive === 1 || search.inactive === "1") out.inactive = 1;
    if (search.reset === 1 || search.reset === "1") out.reset = 1;
    return out;
  },
  head: ({ matches }) => pageTitle(matches, "Masuk"),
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
  SIGN_UP_CLOSED: "Email ini belum terdaftar. Minta super admin menambahkan akun Anda.",
  ACCOUNT_DISABLED: "Akun ini dinonaktifkan. Hubungi super admin.",
  INVALID_ORIGIN: "Permintaan login ditolak oleh pemeriksaan keamanan domain. Muat ulang halaman lalu coba lagi.",
  CROSS_SITE_NAVIGATION_LOGIN_BLOCKED: "Permintaan login ditolak oleh pemeriksaan keamanan. Muat ulang halaman lalu coba lagi.",
};

/** Which field an auth failure belongs to, so the error can sit under it. */
function authErrorField(code?: string): "email" | "password" | null {
  if (!code) return null;
  if (["INVALID_EMAIL", "USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"].includes(code)) return "email";
  if (["INVALID_EMAIL_OR_PASSWORD", "PASSWORD_TOO_SHORT", "PASSWORD_TOO_LONG"].includes(code)) return "password";
  return null;
}

function authError(error: { code?: string; message?: string; status?: number } | null | undefined): string {
  if (!error) return "Tidak bisa masuk. Coba lagi.";
  if (error.code && AUTH_ERRORS[error.code]) return AUTH_ERRORS[error.code];
  if (error.status === 429) return "Terlalu banyak percobaan. Tunggu 1 menit lalu coba lagi.";
  return "Tidak bisa masuk. Periksa email dan kata sandi.";
}

function Login() {
  const search = Route.useSearch();
  const brand = useBranding();
  const navigate = useNavigate();
  const { user, isPending } = useCurrentUserState();
  const [firstAccount, setFirstAccount] = useState(false);
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const [intro, setIntro] = useState(true);
  const introStarted = useRef(false);
  const [message, setMessage] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{ field: "email" | "password"; message: string } | null>(null);
  const target = search.next ?? "/";
  const submitting = useRef(false);

  useEffect(() => {
    let alive = true;
    getSignUpStatus()
      .then((status) => alive && setFirstAccount(status.open))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (isPending || introStarted.current) return;
    introStarted.current = true;
    if ((user && !search.inactive) || search.reset || search.inactive) { setIntro(false); return; }
    try {
      if (sessionStorage.getItem("mektek:intro-seen")) { setIntro(false); return; }
    } catch { /* storage unavailable */ }
    const timer = window.setTimeout(() => {
      try { sessionStorage.setItem("mektek:intro-seen", "1"); } catch { /* storage unavailable */ }
      setIntro(false);
    }, 1500);
    return () => { window.clearTimeout(timer); introStarted.current = false; };
  }, [isPending, user, search.reset, search.inactive]);

  // Already signed in (e.g. a hard reload landed here): go into the app.
  useEffect(() => {
    if (!isPending && user && !search.inactive && !submitting.current) void navigate({ href: target });
  }, [isPending, user, search.inactive, target, navigate]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setMessage(null);
    setFieldError(null);
    try {
      const result = firstAccount
        ? await authClient.signUp.email(
            { email: email.trim(), password, name: nama.trim() || email.trim().split("@")[0] },
            { onSuccess: (ctx) => keepPreviewToken(ctx.response) },
          )
        : await authClient.signIn.email({ email: email.trim(), password }, { onSuccess: (ctx) => keepPreviewToken(ctx.response) });
      if (result.error) {
        submitting.current = false;
        const text = authError(result.error);
        const field = authErrorField(result.error.code);
        if (field) {
          setFieldError({ field, message: text });
          requestAnimationFrame(() => {
            const input = document.getElementById(`login-${field}`) as HTMLInputElement | null;
            input?.focus();
            input?.select();
          });
        } else {
          setMessage(text);
        }
        return;
      }
      setWelcome(true);
      await new Promise<void>(resolve => window.setTimeout(resolve, 3000));
      window.location.href = target;
    } catch {
      submitting.current = false;
      setMessage("Tidak bisa terhubung. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  if (welcome) return <LoadingScreen welcome />;
  if (intro) return <LoadingScreen welcome={!isPending} duration={1500} />;
  return (
    <AuthFrame subtitle="Masuk untuk membuka data">
      <form className="min-w-0 space-y-3" onSubmit={(event) => void submit(event)}>
        <div className="space-y-1 border-b border-line pb-2.5 text-center">
          <h2 className="text-[22px] font-bold leading-tight text-ink sm:text-2xl">{firstAccount ? "Buat super admin" : "Masuk"}</h2>
          {firstAccount ? (
            <p className="text-[13px] leading-relaxed text-pretty text-muted">Akun pertama jadi super admin. Akun lain dibuat di Pengaturan.</p>
          ) : null}
        </div>
        {search.inactive ? <Alert tone="danger" title="Akun nonaktif">Akun ini dinonaktifkan. Hubungi super admin.</Alert> : null}
        {search.reset ? <Alert tone="success" title="Kata sandi diganti">Masuk dengan kata sandi baru.</Alert> : null}
        {firstAccount ? (
          <Field label="Nama">
            <Input value={nama} autoComplete="name" onChange={(event) => setNama(event.target.value)} />
          </Field>
        ) : null}
        <Field label="Email" error={fieldError?.field === "email" ? fieldError.message : null}>
          <Input id="login-email" type="email" required autoComplete="email" value={email} onChange={(event) => { setEmail(event.target.value); setFieldError(null); }} />
        </Field>
        <Field label="Kata sandi" error={fieldError?.field === "password" ? fieldError.message : null}>
          <Input
            id="login-password"
            type="password"
            required
            minLength={8}
            autoComplete={firstAccount ? "new-password" : "current-password"}
            value={password}
            onChange={(event) => { setPassword(event.target.value); setFieldError(null); }}
          />
        </Field>
        {message ? (
          <Alert tone="danger" title="Belum bisa masuk">
            {message}
          </Alert>
        ) : null}
        <div className="grid grid-cols-2 gap-2 border-t border-line pt-2.5 [&>*]:min-w-0">
          {brand.emailReset && !firstAccount ? (
            <Link to="/lupa-password" className={`${btnGhost} min-h-10 w-full min-w-0 break-words px-2 text-center`}>
              Lupa sandi?
            </Link>
          ) : null}
          <Button type="submit" variant="primary" full className={`min-h-10 w-full min-w-0 px-2 ${brand.emailReset && !firstAccount ? "" : "col-start-2"}`} loading={busy} loadingText="Sebentar…">
            {firstAccount ? "Buat akun" : "Masuk"}
          </Button>
        </div>
      </form>
      {!firstAccount ? (
        <p className="mt-3 border-t border-line pt-2.5 text-center text-[13px] leading-relaxed text-pretty text-muted">
          Akun dibuat oleh super admin. {brand.emailReset ? "" : "Lupa kata sandi? Minta super admin membuat kata sandi sementara."}
        </p>
      ) : null}
    </AuthFrame>
  );
}
