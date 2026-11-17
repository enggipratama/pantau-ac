import { useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { saveLogo } from "@/lib/api";
import { adminErrorMessage } from "@/lib/role";
import { Alert } from "@/components/alert";
import { Modal } from "@/components/ui";
import { btnGhost, btnPrimary, btnSecondary } from "@/lib/button-style";

const DEFAULT_LOGO = "/logo.jpg";

export function logoSrc(logo: string | null | undefined): string {
  return logo || DEFAULT_LOGO;
}

export function LogoMark({ logo, className = "" }: { logo?: string | null; className?: string }) {
  return (
    <span className={`grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-md bg-steel-ink sm:h-10 sm:w-10 ${className}`}>
      <img src={logoSrc(logo)} alt="" className="h-full w-full object-contain" />
    </span>
  );
}

export function LogoMenu({ logo }: { logo: string | null }) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(logo);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function openMenu() {
    setDraft(logo);
    setMessage(null);
    setOpen(true);
  }

  async function onFile(list: FileList | null) {
    const picked = list?.[0];
    if (!picked) return;
    setMessage(null);
    try {
      setDraft(await fitImage(picked));
    } catch {
      setMessage("Gambar tidak bisa dipakai. Pilih PNG, JPG, atau WebP.");
    }
  }

  async function save(next: string) {
    setBusy(true);
    setMessage(null);
    const result = await saveLogo({ data: { logo: next } }).catch((err: unknown) => ({ ok: false as const, message: adminErrorMessage(err) }));
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    await router.invalidate();
    setOpen(false);
  }

  return (
    <>
      <button type="button" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md" aria-label="Ganti logo" onClick={openMenu}>
        <LogoMark logo={logo} />
      </button>
      <Modal open={open} title="Ganti logo" onClose={() => setOpen(false)}>
        <p className="text-sm text-pretty text-muted">
          Logo tampil kotak di menu: 36px di ponsel, 40px di layar lebih lebar, supaya tidak menutup menu.
        </p>
        <div className="mt-4 flex items-center gap-4 rounded-xl bg-steel px-4 py-3">
          <LogoMark logo={draft} />
          <span className="text-sm text-steel-ink">Begini tampilnya di menu</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className={btnSecondary} onClick={() => file.current?.click()}>
            Pilih gambar
          </button>
          <button type="button" className={btnPrimary} disabled={busy || !draft} onClick={() => draft && void save(draft)}>
            Simpan logo
          </button>
          <button type="button" className={btnGhost} disabled={busy} onClick={() => void save("")}>
            Pakai logo awal
          </button>
        </div>
        {message ? <Alert tone="danger" title="Logo belum berubah" className="mt-3">{message}</Alert> : null}
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => void onFile(event.target.files)} />
      </Modal>
    </>
  );
}

function fitImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      const max = 128;
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("canvas"));
        return;
      }
      ctx.drawImage(image, 0, 0, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/png"));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image"));
    };
    image.src = url;
  });
}
