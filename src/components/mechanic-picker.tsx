import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { getEmployees } from "@/lib/api";
import { useSiteKode } from "@/lib/role";

type Employee = { id: number; nrp: string; name: string; jobTitle: string; status: string; siteActive: boolean };

function names(raw: string) {
  return [...new Map(
    raw.split(",")
      .map((name) => name.trim().replace(/\s+/g, " "))
      .filter(Boolean)
      .map((name) => [name.toLocaleLowerCase("id-ID"), name]),
  ).values()];
}

/** Multi-select dropdown restricted to active employees assigned to the current site. */
export function MechanicPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const site = useSiteKode();
  const [loaded, setLoaded] = useState<{site:string;employees:Employee[]}|null>(null);
  const employees=loaded?.site===site?loaded.employees:[];
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const selected = names(value);

  useEffect(() => {
    let live = true;
    setLoading(true);
    getEmployees({ data: { site } })
      .then((result) => {
        if (live && result.siteCode===site) setLoaded({site,employees:result.employees.filter((employee) => employee.status === "Aktif" && employee.siteActive)});
      })
      .catch(() => {
        if (live) setLoaded(null);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => { live = false; };
  }, [site]);

  const filtered = useMemo(() => employees.filter((employee) =>
    !selected.some((name) => name.toLocaleLowerCase("id-ID") === employee.name.toLocaleLowerCase("id-ID")) &&
    (employee.name + " " + employee.nrp + " " + employee.jobTitle)
      .toLocaleLowerCase("id-ID")
      .includes(query.trim().toLocaleLowerCase("id-ID")),
  ).slice(0, 30), [employees, selected, query]);

  function toggle(name: string) {
    const exists = selected.some((item) => item.toLocaleLowerCase("id-ID") === name.toLocaleLowerCase("id-ID"));
    onChange((exists
      ? selected.filter((item) => item.toLocaleLowerCase("id-ID") !== name.toLocaleLowerCase("id-ID"))
      : [...selected, name]
    ).join(", "));
  }

  return (
    <div className="min-w-0 space-y-2">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((name) => (
            <span key={name.toLocaleLowerCase("id-ID")} title={name} className="inline-flex min-h-8 max-w-full items-center gap-0.5 rounded-md border border-line bg-soft pl-1.5 pr-0.5 text-[11px] font-semibold text-ink">
              <span className="truncate">{name}</span>
              <button type="button" aria-label={"Hapus " + name} onClick={() => toggle(name)} className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-card hover:text-ink">
                <X className="size-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => { setOpen((current) => !current); setQuery(""); }}
          className="flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-field bg-card px-2.5 text-left text-[13px] font-medium md:h-8 text-ink outline-none transition-colors hover:bg-soft focus:border-steel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel md:text-[13px]"
        >
          <span className={selected.length ? "truncate" : "truncate text-muted"}>
            {selected.length ? selected.length + " mekanik dipilih" : "Pilih nama mekanik"}
          </span>
          <ChevronDown className={`size-4 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>

        {open && (
          <div className="absolute left-0 top-full z-[80] mt-1 w-[min(max(100%,18rem),calc(100vw-1rem))] max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl border border-line bg-card shadow-lg">
            <div className="border-b border-line p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input
                  autoFocus
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
                  placeholder="Cari nama / NRP"
                  aria-label="Cari karyawan"
                  className="h-9 w-full rounded-lg border border-field bg-card pl-9 pr-2.5 text-[13px] font-medium md:h-8 text-ink outline-none placeholder:text-muted focus:border-steel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel md:text-[13px]"
                />
              </div>
            </div>

            <div role="listbox" aria-multiselectable="true" className="max-h-52 overflow-y-auto overscroll-contain p-2">
              {loading ? (
                <p className="px-2.5 py-1.5 text-xs text-muted">Memuat karyawan…</p>
              ) : filtered.length ? filtered.map((employee) => (
                <button
                  key={employee.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => { toggle(employee.name); setQuery(""); }}
                  title={`${employee.name} · ${employee.nrp}${employee.jobTitle ? " · " + employee.jobTitle : ""}`} className="flex min-h-9 md:min-h-8 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-line mb-1.5 last:mb-0 px-2.5 py-1.5 text-left outline-none ui-option hover:bg-soft focus:bg-soft"
                >
                  <span className="min-w-0">
                    <span className="block whitespace-normal break-words text-[13px] font-medium leading-snug text-ink">{employee.name}</span>
                    <span className="block whitespace-normal break-words text-xs leading-snug text-muted">{employee.nrp}{employee.jobTitle ? " · " + employee.jobTitle : ""}</span>
                  </span>
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-md border border-line text-transparent">
                    <Check className="size-3.5" />
                  </span>
                </button>
              )) : (
                <p className="px-2.5 py-1.5 text-xs text-muted">
                  {employees.length ? "0 karyawan sesuai cari." : "Belum ada karyawan aktif di site ini."}
                </p>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-line p-2">
              <span className="text-xs tabular-nums text-muted">{selected.length} dipilih</span>
              <button type="button" onClick={() => setOpen(false)} className="min-h-9 md:min-h-8 rounded-lg px-2.5 text-[13px] font-semibold text-steel hover:bg-soft">Selesai</button>
            </div>
          </div>
        )}
      </div>
      <p className="text-xs text-muted">Karyawan aktif site ini saja.</p>
    </div>
  );
}
