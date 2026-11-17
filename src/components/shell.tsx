import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import * as Dialog from "@radix-ui/react-dialog";
import { BookOpen, ChartLine, ClipboardPen, Database, Gauge, House, List, LogIn, LogOut, Menu, X, type LucideIcon } from "lucide-react";
import { LogoMark, LogoMenu } from "@/components/logo-menu";
import { signOut } from "@/lib/auth/client";
import { useCurrentUser } from "@/lib/auth/use-current-user";

type NavLink = { to: "/" | "/input" | "/monitoring" | "/tren" | "/hm" | "/master" | "/panduan"; label: string; icon: LucideIcon; admin?: true };

const LINKS: NavLink[] = [
  { to: "/", label: "Hari ini", icon: House },
  { to: "/input", label: "Catat", icon: ClipboardPen, admin: true },
  { to: "/monitoring", label: "Daftar", icon: List },
  { to: "/tren", label: "Tren", icon: ChartLine },
  { to: "/hm", label: "HM", icon: Gauge },
  { to: "/master", label: "Master", icon: Database },
  { to: "/panduan", label: "Panduan", icon: BookOpen },
];

function isActive(pathname: string, to: string) {
  return to === "/" ? pathname === "/" : pathname.startsWith(to);
}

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
          <Link to="/" className="inline-flex min-h-11 shrink-0 flex-col justify-center leading-none">
            <span className="block text-sm font-semibold">Pantau AC</span>
            <span className="mt-0.5 hidden text-[11px] text-steel-ink/70 sm:block">Umur pakai komponen</span>
          </Link>
          <nav className="ml-auto hidden min-w-0 items-center gap-1 lg:flex" aria-label="Menu utama">
            {LINKS.filter((link) => isAdmin || !link.admin).map((link) => {
              const active = isActive(pathname, link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  aria-current={active ? "page" : undefined}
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
          <MobileMenu pathname={pathname} isAdmin={isAdmin} signedIn={signedIn} />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 py-5 sm:px-4 sm:py-6">{children}</main>
    </div>
  );
}

/** Below lg: a hamburger in the header opens a drawer with every page (Radix Dialog: focus trap, Esc, backdrop). */
function MobileMenu({ pathname, isAdmin, signedIn }: { pathname: string; isAdmin: boolean; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const links = LINKS.filter((link) => isAdmin || !link.admin);
  const current = links.find((link) => isActive(pathname, link.to));
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-md border border-steel-ink/30 px-3 text-sm font-medium text-steel-ink hover:bg-white/10 lg:hidden"
        aria-label={`Buka menu${current ? `, sekarang di ${current.label}` : ""}`}
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
        <span className="max-[359px]:sr-only">{current?.label ?? "Menu"}</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="drawer-fade fixed inset-0 z-50 bg-ink/50 lg:hidden" />
        <Dialog.Content
          aria-describedby={undefined}
          className="drawer-in fixed inset-y-0 right-0 z-50 flex w-[min(20rem,86vw)] flex-col bg-card pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-ink lg:hidden"
        >
          <div className="flex h-14 items-center justify-between border-b border-line pr-2 pl-4">
            <Dialog.Title className="text-base font-semibold">Menu</Dialog.Title>
            <Dialog.Close className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md hover:bg-soft" aria-label="Tutup menu">
              <X className="h-5 w-5" aria-hidden="true" />
            </Dialog.Close>
          </div>
          <nav aria-label="Menu utama" className="flex-1 overflow-y-auto py-2">
            <ul>
              {links.map((link) => {
                const Icon = link.icon;
                const active = isActive(pathname, link.to);
                return (
                  <li key={link.to}>
                    <Link
                      to={link.to}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setOpen(false)}
                      className={`mx-2 flex min-h-12 items-center gap-3 rounded-md px-3 text-sm ${active ? "bg-steel font-semibold text-steel-ink" : "hover:bg-soft"}`}
                    >
                      <Icon className={`h-5 w-5 ${active ? "" : "text-steel"}`} aria-hidden="true" />
                      {link.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="border-t border-line p-3">
            {isAdmin ? <DrawerSignOut /> : (
              <Link
                to="/login"
                search={signedIn ? { denied: 1 } : { next: pathname }}
                onClick={() => setOpen(false)}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-steel px-4 text-sm font-medium text-steel-ink"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Masuk sebagai admin
              </Link>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function DrawerSignOut() {
  const user = useCurrentUser();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div>
      {user?.primaryEmail ? <p className="mb-2 truncate px-1 text-xs text-muted">Masuk sebagai {user.primaryEmail}</p> : null}
      <button
        type="button"
        disabled={busy}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md border border-field px-4 text-sm font-medium disabled:opacity-60"
        onClick={() => {
          setBusy(true);
          setFailed(false);
          signOut("/").catch(() => {
            setBusy(false);
            setFailed(true);
          });
        }}
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        {failed ? "Gagal, ulangi" : busy ? "Keluar…" : "Keluar"}
      </button>
    </div>
  );
}
