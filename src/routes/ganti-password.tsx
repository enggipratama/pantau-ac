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
  const [fieldError, setFieldError] = useState<{ field: "current" | "next" | "again"; message: string } | null>(null);
  function fail(field: "current" | "next" | "again", text: string) {
    setFieldError({ field, message: text });
    requestAnimationFrame(() => {
      const input = document.getElementById(`ganti-${field}`) as HTMLInputElement | null;
      input?.focus();
      input?.select();
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (next !== again) {
      fail("again", "Ulangi kata sandi baru yang sama.");
      return;
    }
    setBusy(true);
    setMessage(null);
    setFieldError(null);
    const result = await changeOwnPassword({ data: { current, next } }).catch(() => ({ ok: false as const, message: "Tidak tersimpan. Coba lagi." }));
    setBusy(false);
    if (!result.ok) {
      if (result.message.includes("lama salah")) fail("current", result.message);
      else if (result.message.includes("harus berbeda")) fail("next", result.message);
      else setMessage(result.message);
      return;
    }
    window.location.href = "/";
  }

  return (
    <AuthFrame subtitle="Ganti kata sandi">
      <form className="min-w-0 space-y-3" onSubmit={(event) => void submit(event)}>
        {!forced ? <Link to="/" aria-label="Kembali ke aplikasi" className={`${btnGhost} min-h-10 self-start px-3 md:min-h-9`}>← Kembali</Link> : null}
        <div className="space-y-1 border-b border-line pb-2.5 text-center">
          <h2 className="text-[22px] font-bold leading-tight text-ink sm:text-2xl">Ganti kata sandi</h2>
          <p className="text-[13px] leading-relaxed text-pretty text-muted">Kata sandi baru dipakai untuk masuk berikutnya.</p>
        </div>
        {forced ? (
          <Alert tone="info" title="Kata sandi sementara">
            Akun ini memakai kata sandi sementara dari super admin. Buat kata sandi sendiri sebelum lanjut.
          </Alert>
        ) : null}
        <Field label={forced ? "Kata sandi sementara" : "Kata sandi lama"} error={fieldError?.field === "current" ? fieldError.message : null}>
          <Input id="ganti-current" type="password" required autoComplete="current-password" value={current} onChange={(event) => { setCurrent(event.target.value); setFieldError(null); }} />
        </Field>
        <Field label="Kata sandi baru" helper="Min. 8 karakter." error={fieldError?.field === "next" ? fieldError.message : null}>
          <Input id="ganti-next" type="password" required minLength={8} autoComplete="new-password" value={next} onChange={(event) => { setNext(event.target.value); setFieldError(null); }} />
        </Field>
        <Field label="Ulangi kata sandi" error={fieldError?.field === "again" ? fieldError.message : null}>
          <Input id="ganti-again" type="password" required minLength={8} autoComplete="new-password" value={again} onChange={(event) => { setAgain(event.target.value); setFieldError(null); }} />
        </Field>
        {message ? <Alert tone="danger" title="Belum tersimpan">{message}</Alert> : null}
        <div className="grid grid-cols-2 gap-2 border-t border-line pt-2.5 [&>*]:min-w-0">
          <button type="button" className={`${btnGhost} min-h-10 w-full px-2`} onClick={() => void signOut("/login").catch(() => undefined)}>
            Keluar
          </button>
          <Button type="submit" variant="primary" full className="min-h-10 w-full min-w-0 px-2" loading={busy} aria-label="Simpan kata sandi baru" title="Simpan kata sandi baru">
            Simpan
          </Button>
        </div>
      </form>
    </AuthFrame>
  );
}
