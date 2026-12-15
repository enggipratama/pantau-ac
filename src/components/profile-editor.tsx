import { DeviceSessions } from "@/components/device-sessions";
import { useEffect, useState, type FormEvent } from "react";
import { buttonClass } from "@/lib/button-style";
import { DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Camera, KeyRound, Trash2 } from "lucide-react";
import { useRouter } from "@tanstack/react-router";
import { Modal, Field } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/button";
import { Alert } from "@/components/alert";
import { fitImage } from "@/lib/fit-image";
import { getOwnProfile, updateOwnProfile } from "@/lib/profile-api";
import { changeOwnPassword } from "@/lib/session-api";
import { showToast } from "@/lib/toast";

export function UserAvatar({ image, name, size = "md" }: { image?: string | null; name: string; size?: "sm" | "md" | "lg" }) {
  const dims = size === "lg" ? "h-20 w-20 text-xl" : size === "sm" ? "h-8 w-8 text-[11px]" : "h-10 w-10 text-sm";
  return <span className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-soft font-semibold text-steel ${dims}`}>
    {image ? <img src={image} alt={`Foto profil ${name}`} className="h-full w-full object-cover"/> : name.trim().split(/\s+/).slice(0,2).map(s=>s[0]?.toUpperCase()).join("") || "?"}
  </span>;
}

/** Users can update only their own public identity/photo; password is a separate verified action. */
export function ProfileEditor({ open, onClose, initialMode = "profile" }: { open: boolean; onClose: () => void; initialMode?: "profile" | "password" }) {
  const router = useRouter();
  const [mode, setMode] = useState<"profile" | "password" | "devices">("profile");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let live = true;
    setLoading(true); setError(""); setMode(initialMode);
    void getOwnProfile().then((p) => {
      if (!live) return;
      setName(p.name); setUsername(p.username || ""); setEmail(p.email); setImage(p.image);
    }).catch(() => { if (live) setError("Profil tidak bisa dimuat."); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [open, initialMode]);

  async function pick(file?: File) {
    if (!file) return;
    if (!["image/png","image/jpeg","image/webp"].includes(file.type) || file.size > 5_000_000) { setError("Gunakan PNG/JPG/WebP maksimal 5 MB."); return; }
    try {
      const png = await fitImage(file, 180);
      if (png.length > 120_000) { setError("Ukuran gambar terlalu besar setelah kompresi."); return; }
      setImage(png); setError("");
    } catch { setError("Foto tidak dapat dibaca."); }
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await updateOwnProfile({ data: { name, username, image } });
      if (!result.ok) { setError(result.message); return; }
      await router.invalidate();
      showToast("Profil berhasil diperbarui."); onClose();
    } catch { setError("Profil tidak tersimpan. Coba lagi."); }
    finally { setBusy(false); }
  }
  async function savePassword(event: FormEvent) {
    event.preventDefault();
    if (next !== again) { setError("Konfirmasi kata sandi tidak cocok."); return; }
    setBusy(true); setError("");
    try {
      const result = await changeOwnPassword({ data: { current, next } });
      if (!result.ok) { setError(result.message); return; }
      setCurrent(""); setNext(""); setAgain(""); setMode("profile");
      showToast("Kata sandi berhasil diganti.");
    } catch { setError("Gagal mengganti kata sandi."); }
    finally { setBusy(false); }
  }

  return <Modal open={open} onClose={onClose} title={mode === "profile" ? "Ubah profil saya" : mode==="devices"?"Sesi & perangkat":"Ganti kata sandi"}>
    {loading ? <div role="status" aria-label="Memuat profil" className="space-y-4 py-5"><span className="sr-only">Memuat profil…</span><Skeleton className="h-14 w-14 rounded-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-2/3" /></div> : mode === "profile" ? (
      <form className="space-y-3" onSubmit={(event) => void saveProfile(event)}>
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-soft/30 p-3">
          <UserAvatar image={image} name={name} size="lg"/>
          <div className="flex min-w-0 flex-col gap-2">
            <label className={buttonClass("secondary", { className: "cursor-pointer shadow-none hover:shadow-none focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-steel" })}>
              <Camera className="h-4 w-4" aria-hidden="true"/> Unggah foto profil
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])}/>
            </label>
            {image ? <button type="button" onClick={() => setImage(null)} className={buttonClass("dangerSoft", { className: "shadow-none hover:shadow-none" })}><Trash2 className="h-4 w-4" aria-hidden="true"/>Hapus foto</button> : null}
          </div>
        </div>
        <Field label="Nama lengkap"><Input required minLength={1} maxLength={80} value={name} onChange={(e) => setName(e.target.value)}/></Field>
        <Field label="Username untuk Chat"><Input required minLength={3} maxLength={30} pattern="[a-z][a-z0-9_]{2,29}" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g,""))} placeholder="username"/></Field>
        <Field label="Email akun (hanya super admin yang dapat mengganti)"><Input disabled value={email}/></Field>
        <p className="text-xs leading-relaxed text-muted">Peran, akses site, status akun, dan pengaturan ulang kata sandi pengguna lain tetap dikelola super admin.</p>
        {error ? <Alert tone="danger" title="Periksa kembali">{error}</Alert> : null}
        <Button type="button" variant="secondary" className="w-full" onClick={()=>setMode("devices")}>Kelola sesi & perangkat</Button>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => { setError(""); setMode("password"); }}><KeyRound className="h-4 w-4" aria-hidden="true"/>Ganti kata sandi</Button>
          <Button type="submit" variant="primary" loading={busy}>Simpan profil</Button>
        </DialogFooter>
      </form>
    ) : mode==="devices"?<div className="space-y-3"><DeviceSessions/><Button variant="secondary" onClick={()=>setMode("profile")}>Kembali ke profil</Button></div>: <form onSubmit={(event) => void savePassword(event)} className="space-y-3">
      <button type="button" onClick={() => { setMode("profile"); setError(""); }} className="inline-flex min-h-9 items-center text-sm font-medium text-steel">← Kembali ke profil</button>
      <Field label="Kata sandi lama"><Input required type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)}/></Field>
      <Field label="Kata sandi baru (minimal 8 karakter)"><Input required type="password" minLength={8} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)}/></Field>
      <Field label="Konfirmasi kata sandi baru"><Input required type="password" minLength={8} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)}/></Field>
      {error ? <Alert tone="danger" title="Belum tersimpan">{error}</Alert> : null}
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={() => { setMode("profile"); setError(""); }}>Kembali</Button>
        <Button type="submit" variant="primary" loading={busy}>Simpan kata sandi</Button>
      </DialogFooter>
    </form>}
  </Modal>;
}
