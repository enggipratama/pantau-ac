import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Field } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/button";
import { btnGhost } from "@/lib/button-style";
import { Alert } from "@/components/alert";
import { AuthFrame } from "@/components/auth-frame";
import { useBranding } from "@/lib/brand-hooks";
import { authClient } from "@/lib/auth/client";
import { pageTitle } from "@/lib/page-title";

export const Route = createFileRoute("/lupa-password")({
  head: ({ matches }) => pageTitle(matches, "Lupa kata sandi"),
  component: ForgotPassword,
});

function ForgotPassword() {
  const brand = useBranding();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    setEmailError(null);
    const result = await authClient
      .requestPasswordReset({ email: email.trim(), redirectTo: `${window.location.origin}/reset-password` })
      .catch(() => ({ error: { status: 0 } }));
    setBusy(false);
    if (result.error?.status === 429) {
      setMessage("Terlalu banyak permintaan. Tunggu beberapa menit.");
      return;
    }
    if (result.error) {
      if (result.error.status === 404) {
        setEmailError("Email tidak terdaftar. Pastikan alamat email benar atau hubungi super admin.");
        requestAnimationFrame(() => {
          const input = document.getElementById("lupa-email") as HTMLInputElement | null;
          input?.focus();
          input?.select();
        });
      } else {
        setMessage("Permintaan atur ulang gagal. Coba lagi nanti.");
      }
      return;
    }
    setSent(true);
  }

  return (
    <AuthFrame subtitle="Atur ulang kata sandi">
      {!brand.emailReset ? (
        <Alert tone="info" title="Email belum aktif">
          Minta super admin membuat kata sandi sementara untuk akun Anda.
        </Alert>
      ) : sent ? (
        <Alert tone="success" title="Email terdaftar">
          Permintaan reset diterima. Periksa kotak masuk atau spam. Tautan berlaku selama 30 menit.
        </Alert>
      ) : (
        <form className="min-w-0 space-y-3" onSubmit={(event) => void submit(event)}>
          <div className="space-y-1 border-b border-line pb-2.5 text-center">
            <h2 className="text-[22px] font-bold leading-tight text-ink sm:text-2xl">Lupa kata sandi</h2>
            <p className="text-[13px] leading-relaxed text-pretty text-muted">Tautan atur ulang dikirim ke email akun dan berlaku 30 menit.</p>
          </div>
          <Field label="Email" error={emailError}>
            <Input id="lupa-email" type="email" required autoComplete="email" value={email} onChange={(event) => { setEmail(event.target.value); setEmailError(null); }} />
          </Field>
          {message ? <Alert tone="danger" title="Belum terkirim">{message}</Alert> : null}
          <div className="grid grid-cols-2 gap-2 border-t border-line pt-2.5 [&>*]:min-w-0">
            <Link to="/login" aria-label="Kembali ke Masuk" className={`${btnGhost} min-h-10 w-full px-2 text-center`}>
              Kembali
            </Link>
            <Button type="submit" variant="primary" full className="min-h-10 w-full min-w-0 px-2" loading={busy} loadingText="Mengirim…" aria-label="Kirim tautan atur ulang" title="Kirim tautan atur ulang">
              Kirim tautan
            </Button>
          </div>
        </form>
      )}
      {!brand.emailReset || sent ? (
        <div className="mt-3 flex justify-center border-t border-line pt-2.5">
          <Link to="/login" aria-label="Kembali ke Masuk" className={`${btnGhost} min-h-10 px-4`}>
            Kembali
          </Link>
        </div>
      ) : null}
    </AuthFrame>
  );
}
