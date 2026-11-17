import { Link } from "@tanstack/react-router";

/** Shown to guests where an admin-only action would be. */
export function ViewOnlyNote({ what = "mengubah data" }: { what?: string }) {
  return (
    <p className="rounded-md border border-line bg-card px-3 py-2 text-sm text-pretty text-muted">
      Mode lihat saja.{" "}
      <Link to="/login" search={{ next: typeof window === "undefined" ? "/" : window.location.pathname }} className="text-steel underline underline-offset-4">
        Masuk sebagai admin
      </Link>{" "}
      untuk {what}.
    </p>
  );
}
