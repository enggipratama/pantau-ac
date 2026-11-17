import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import * as Popover from "@radix-ui/react-popover";
import { BookOpen, ChartLine, ClipboardPen, Database, Ellipsis, Gauge, House, List, LogIn, type LucideIcon } from "lucide-react";
import { LogoMark, LogoMenu } from "@/components/logo-menu";
import { signOut } from "@/lib/auth/client";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { Alert } from "@/components/alert";
import { Toaster } from "@/components/ui/sonner";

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

/** Phone bottom bar: four primary destinations, the rest behind "Lainnya". */
const PHONE_PRIMARY_ADMIN = ["/", "/input", "/monitoring", "/hm"];
const PHONE_PRIMARY_GUEST = ["/", "/monitoring", "/tren", "/hm"];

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

function AdminLink({ signedIn, compact = false }: { signedIn: boolean; compact?: boolean }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return (
    <Link
      to="/login"
      search={signedIn ? { denied: 1 } : { next: pathname }}
      className="inline-flex min-h-11 shrink-0 items-center rounded-md border border-steel-ink/40 px-2.5 text-sm font-medium text-steel-ink hover:bg-white/10"
    >
      {compact ? (
        <>
          <LogIn className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Masuk admin
        </>
      ) : (
        "Masuk sebagai admin"
      )}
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
            <span className="mt-0.5 hidden text-xs text-steel-ink/75 sm:block">Umur pakai komponen</span>
          </Link>
          <nav className="ml-auto hidden min-w-0 items-center gap-1 md:flex" aria-label="Menu utama">
            {LINKS.filter((link) => isAdmin || !link.admin).map((link) => {
              const active = isActive(pathname, link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-2.5 text-sm font-medium ${
                    active ? "bg-steel-ink text-steel" : "text-steel-ink/85 hover:bg-white/10"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
            {isAdmin ? <SignOutButton /> : <AdminLink signedIn={signedIn} />}
          </nav>
          <div className="ml-auto md:hidden">{isAdmin ? <SignOutButton /> : <AdminLink signedIn={signedIn} compact />}</div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 py-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-4 sm:py-6 md:pb-6">
        {isAdmin ? null : <GuestNote signedIn={signedIn} pathname={pathname} />}
        {children}
      </main>
      <Toaster />
      <PhoneNav pathname={pathname} isAdmin={isAdmin} />
    </div>
  );
}

function PhoneNav({ pathname, isAdmin }: { pathname: string; isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const visible = LINKS.filter((link) => isAdmin || !link.admin);
  const primaryKeys = isAdmin ? PHONE_PRIMARY_ADMIN : PHONE_PRIMARY_GUEST;
  const primary = visible.filter((link) => primaryKeys.includes(link.to));
  const rest = visible.filter((link) => !primaryKeys.includes(link.to));
  const restActive = rest.some((link) => isActive(pathname, link.to));
  const item = "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium";
  return (
    <nav
      aria-label="Menu utama"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-steel pb-[env(safe-area-inset-bottom)] text-steel-ink md:hidden"
    >
      <ul className="flex">
        {primary.map((link) => {
          const active = isActive(pathname, link.to);
          const Icon = link.icon;
          return (
            <li key={link.to} className="flex flex-1">
              <Link
                to={link.to}
                aria-current={active ? "page" : undefined}
                className={`${item} ${active ? "text-steel-ink" : "text-steel-ink/75"}`}
              >
                <span className={`inline-flex h-7 w-12 items-center justify-center rounded-md ${active ? "bg-steel-ink text-steel" : ""}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                {link.label}
              </Link>
            </li>
          );
        })}
        <li className="flex flex-1">
          <Popover.Root open={open} onOpenChange={setOpen}>
            <Popover.Trigger className={`${item} ${restActive ? "text-steel-ink" : "text-steel-ink/75"}`} aria-label={`Lainnya: ${rest.map((link) => link.label).join(", ")}`}>
              <span className={`inline-flex h-7 w-12 items-center justify-center rounded-md ${restActive ? "bg-steel-ink text-steel" : ""}`}>
                <Ellipsis className="h-5 w-5" aria-hidden="true" />
              </span>
              Lainnya
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content side="top" align="end" sideOffset={6} collisionPadding={8} className="z-50 w-56 overflow-hidden rounded-xl border border-line bg-card text-ink">
                <ul>
                  {rest.map((link) => {
                    const Icon = link.icon;
                    const active = isActive(pathname, link.to);
                    return (
                      <li key={link.to} className="border-b border-line last:border-b-0">
                        <Link
                          to={link.to}
                          aria-current={active ? "page" : undefined}
                          className={`flex min-h-12 items-center gap-3 px-4 text-sm ${active ? "bg-soft font-semibold" : "hover:bg-soft"}`}
                        >
                          <Icon className="h-4 w-4 text-steel" aria-hidden="true" />
                          {link.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </li>
      </ul>
    </nav>
  );
}

/** Guests: one quiet line on every page so the missing edit buttons make sense. */
function GuestNote({ signedIn, pathname }: { signedIn: boolean; pathname: string }) {
  return (
    <Alert tone="info" compact className="mb-4" title="Mode lihat saja.">
      <Link to="/login" search={signedIn ? { denied: 1 } : { next: pathname }} className="inline-flex min-h-6 items-center font-medium text-steel underline underline-offset-4">
        Login admin
      </Link>{" "}
      untuk mencatat.
    </Alert>
  );
}
