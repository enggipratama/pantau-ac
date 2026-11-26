import { useState, type FormEvent } from "react";
import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { Field } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/button";
import { Alert } from "@/components/alert";
import { AuthFrame } from "@/components/auth-frame";
import { signOut } from "@/lib/auth/client";
import { changeOwnPassword, getAppContext } from "@/lib/session-api";
import { pageTitle } from "@/lib/page-title";
import { btnGhost } from "@/lib/button-style";

/** Own password change. Forced here after a temporary password (must_change_password). */
export const Route = createFileRoute("/ganti-password")({
  beforeLoad: async () => {
    const ctx = await getAppContext();
    if (!ctx.signedIn) throw redirect({ to: "/login", search: { next: "/ganti-password" } });
    return { forced: ctx.mustChangePassword };
  },
  loader: ({ context }) => ({ forced: context.forced }),
  head: ({ matches }) => pageTitle(matches, "Ganti kata sandi"),
  component: ChangePassword,
});

function ChangePassword() {
  const { forced } = Route.useLoaderData();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (next !== again) {
      setMessage("Ulangi kata sandi baru yang sama.");
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await changeOwnPassword({ data: { current, next } }).catch(() => ({ ok: false as const, message: "Tidak tersimpan. Coba lagi." }));
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    window.location.href = "/";
  }

  return (
    <AuthFrame subtitle="Ganti kata sandi">
      <form className="space-y-3" onSubmit={(event) => void submit(event)}>
        {!forced ? <Link to="/" className="inline-flex min-h-10 items-center text-sm font-semibold text-steel">← Kembali ke aplikasi</Link> : null}
        <h2 className="text-base font-semibold">{forced ? "Wajib ganti kata sandi" : "Ganti kata sandi"}</h2>
        {forced ? (
          <Alert tone="info" title="Kata sandi sementara">
            Akun ini memakai kata sandi sementara dari super admin. Buat kata sandi sendiri sebelum lanjut.
          </Alert>
        ) : null}
        <Field label={forced ? "Kata sandi sementara" : "Kata sandi lama"}>
          <Input type="password" required autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} />
        </Field>
        <Field label="Kata sandi baru (min. 8 karakter)">
          <Input type="password" required minLength={8} autoComplete="new-password" value={next} onChange={(event) => setNext(event.target.value)} />
        </Field>
        <Field label="Ulangi kata sandi baru">
          <Input type="password" required minLength={8} autoComplete="new-password" value={again} onChange={(event) => setAgain(event.target.value)} />
        </Field>
        {message ? <Alert tone="danger" title="Belum tersimpan">{message}</Alert> : null}
        <Button type="submit" variant="primary" full loading={busy}>
          Simpan kata sandi baru
        </Button>
        <button type="button" className={`${btnGhost} w-full`} onClick={() => void signOut("/login").catch(() => undefined)}>
          Keluar
        </button>
      </form>
    </AuthFrame>
  );
}
