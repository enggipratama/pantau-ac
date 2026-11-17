import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { LogoMark, LogoMenu } from "@/components/logo-menu";
import { signOut } from "@/lib/auth/client";
import { useCurrentUser } from "@/lib/auth/use-current-user";

const LINKS = [
  { to: "/", label: "Hari ini" },
  { to: "/input", label: "Catat", admin: true },
  { to: "/monitoring", label: "Daftar" },
  { to: "/tren", label: "Tren" },
  { to: "/hm", label: "HM" },
  { to: "/master", label: "Master" },
  { to: "/panduan", label: "Panduan" },
] as const;

function SignOutButton() {
  const user = useCurrentUser();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!user || user.isDevFallback) return null;
  return (
    <button
      type="button"
      title={user.primaryEmail ? `Keluar dari ${user.primaryEmail}` : "Keluar"}
      className="inline-flex min-h-11 shrink-0 items-center rounded-md px-2.5 text-sm font-medium text-steel-ink/85 hover:bg-white/10 disabled:opacity-60"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        setFailed(false);
        signOut("/").catch(() => {
          setBusy(false);
          setFailed(true);
        });
      }}
    >
      {failed ? "Gagal, ulangi" : busy ? "Keluar…" : "Keluar"}
    </button>
  );
}

function AdminLink({ signedIn }: { signedIn: boolean }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return (
    <Link
      to="/login"
      search={signedIn ? { denied: 1 } : { next: pathname }}
      className="inline-flex min-h-11 shrink-0 items-center rounded-md border border-steel-ink/40 px-2.5 text-sm font-medium text-steel-ink hover:bg-white/10"
    >
      Masuk sebagai admin
    </Link>
  );
}

export function Shell({
  children,
  logo = null,
  isAdmin = false,
  signedIn = false,
}: {
  children: ReactNode;
  logo?: string | null;
  isAdmin?: boolean;
  signedIn?: boolean;
}) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-black/10 bg-steel text-steel-ink">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3">
          {isAdmin ? (
            <LogoMenu logo={logo} />
          ) : (
            <span className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center">
              <LogoMark logo={logo} />
            </span>
          )}
          <Link to="/" className="shrink-0 leading-none">
            <span className="block text-sm font-semibold">Pantau AC</span>
            <span className="mt-0.5 hidden text-[11px] text-steel-ink/70 sm:block">Umur pakai komponen</span>
          </Link>
          <nav className="nav-scroll ml-auto flex min-w-0 items-center gap-1 overflow-x-auto">
            {LINKS.filter((link) => isAdmin || !("admin" in link)).map((link) => {
              const active = link.to === "/" ? pathname === "/" : pathname.startsWith(link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`inline-flex min-h-11 shrink-0 items-center rounded-md px-2.5 text-sm font-medium ${
                    active ? "bg-steel-ink text-steel" : "text-steel-ink/85 hover:bg-white/10"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
            {isAdmin ? <SignOutButton /> : <AdminLink signedIn={signedIn} />}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 py-5 sm:px-4 sm:py-6">{children}</main>
    </div>
  );
}
