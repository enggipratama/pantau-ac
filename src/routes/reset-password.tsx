import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Field } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/button";
import { Alert } from "@/components/alert";
import { AuthFrame } from "@/components/auth-frame";
import { btnGhost } from "@/lib/button-style";
import { authClient } from "@/lib/auth/client";
import { pageTitle } from "@/lib/page-title";

type ResetSearch = { token?: string; error?: string };

export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>): ResetSearch => ({
    token: typeof search.token === "string" ? search.token : undefined,
    error: typeof search.error === "string" ? search.error : undefined,
  }),
  head: ({ matches }) => pageTitle(matches, "Kata sandi baru"),
  component: ResetPassword,
});

function ResetPassword() {
  const search = Route.useSearch();
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [againError, setAgainError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (next !== again) {
      setAgainError("Ulangi kata sandi yang sama.");
      requestAnimationFrame(() => {
        const input = document.getElementById("reset-again") as HTMLInputElement | null;
        input?.focus();
        input?.select();
      });
      return;
    }
    setBusy(true);
    setMessage(null);
    setAgainError(null);
    const result = await authClient.resetPassword({ newPassword: next, token: search.token ?? "" }).catch(() => ({ error: { status: 0 } }));
    setBusy(false);
    if (result.error) {
      setMessage(result.error.status === 429 ? "Terlalu banyak percobaan. Tunggu beberapa menit." : "Tautan kedaluwarsa atau tidak valid atau sudah dipakai. Minta tautan baru.");
      return;
    }
    window.location.href = "/login?reset=1";
  }

  return (
    <AuthFrame subtitle="Buat kata sandi baru">
      {!search.token || search.error ? (
        <Alert tone="danger" title="Tautan kedaluwarsa atau tidak valid">
          Tautan atur ulang salah atau sudah kedaluwarsa. <Link to="/lupa-password" className="break-words font-semibold underline underline-offset-4">Minta tautan baru</Link>.
        </Alert>
      ) : (
        <form className="min-w-0 space-y-2" onSubmit={(event) => void submit(event)}>
          <div className="space-y-1 border-b border-line pb-2.5 text-center">
            <h2 className="text-[22px] font-bold leading-tight text-ink sm:text-2xl">Kata sandi baru</h2>
            <p className="text-[13px] leading-relaxed text-pretty text-muted">Setelah disimpan, masuk lagi dengan kata sandi baru.</p>
          </div>
          <Field label="Kata sandi baru" helper="Min. 8 karakter.">
            <Input type="password" required minLength={8} autoComplete="new-password" value={next} onChange={(event) => setNext(event.target.value)} />
          </Field>
          <Field label="Ulangi kata sandi" error={againError}>
            <Input id="reset-again" type="password" required minLength={8} autoComplete="new-password" value={again} onChange={(event) => { setAgain(event.target.value); setAgainError(null); }} />
          </Field>
          {message ? <Alert tone="danger" title="Belum tersimpan">{message}</Alert> : null}
          <div className="grid grid-cols-2 gap-2 border-t border-line pt-2.5 [&>*]:min-w-0">
            <Link to="/login" aria-label="Kembali ke Masuk" className={`${btnGhost} w-full px-2 text-center`}>
              Kembali
            </Link>
            <Button type="submit" variant="primary" full className="w-full min-w-0 px-2" loading={busy} aria-label="Simpan kata sandi" title="Simpan kata sandi">
              Simpan
            </Button>
          </div>
        </form>
      )}
    </AuthFrame>
  );
}
