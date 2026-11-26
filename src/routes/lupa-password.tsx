import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Field } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/button";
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

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const result = await authClient
      .requestPasswordReset({ email: email.trim(), redirectTo: `${window.location.origin}/reset-password` })
      .catch(() => ({ error: { status: 0 } }));
    setBusy(false);
    if (result.error?.status === 429) {
      setMessage("Terlalu banyak permintaan. Tunggu beberapa menit.");
      return;
    }
    // Same answer whether or not the email exists (no account probing).
    setSent(true);
  }

  return (
    <AuthFrame subtitle="Atur ulang kata sandi">
      {!brand.emailReset ? (
        <Alert tone="info" title="Reset lewat email belum aktif">
          Minta super admin membuat kata sandi sementara untuk akun Anda.
        </Alert>
      ) : sent ? (
        <Alert tone="success" title="Cek email Anda">
          <p>Jika email Anda terdaftar, tautan reset akan dikirim dan berlaku selama 1 jam.</p>
          <p className="mt-2">Jika email tidak terdaftar, tautan tidak akan dikirim. Pastikan alamat email sudah benar atau hubungi Superadmin.</p>
        </Alert>
      ) : (
        <form className="space-y-3" onSubmit={(event) => void submit(event)}>
          <h2 className="text-base font-semibold">Lupa kata sandi</h2>
          <Field label="Email">
            <Input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </Field>
          {message ? <Alert tone="danger" title="Belum terkirim">{message}</Alert> : null}
          <Button type="submit" variant="primary" full loading={busy} loadingText="Mengirim…">
            Kirim tautan reset
          </Button>
        </form>
      )}
      <Link to="/login" className="mt-4 inline-flex min-h-10 items-center text-sm text-steel underline underline-offset-4">
        Kembali ke Masuk
      </Link>
    </AuthFrame>
  );
}
