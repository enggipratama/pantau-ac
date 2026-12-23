import { Alert } from "@/components/alert";

/** Signed in, but no site granted yet (and not a global role). */
export function NoAccess() {
  return (
    <div className="max-w-xl space-y-2">
      <h1 className="text-[22px] font-bold sm:text-[26px] leading-tight text-ink">Belum ada akses site</h1>
      <Alert tone="info" title="Akun sudah aktif, tetapi belum diberi site.">
        Minta super admin memberi akses site (admin atau lihat saja) di Pengaturan, lalu muat ulang halaman ini.
      </Alert>
    </div>
  );
}
