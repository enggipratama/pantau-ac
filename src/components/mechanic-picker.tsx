import { useEffect, useMemo, useState } from "react";
import { MultiPicker } from "@/components/multi-picker";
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
export function MechanicPicker({ value, onChange, label = "Nama mekanik" }: { value: string; onChange: (value: string) => void; label?: string }) {
  const site = useSiteKode();
  const [loaded, setLoaded] = useState<{site:string;employees:Employee[]}|null>(null);
  const employees=loaded?.site===site?loaded.employees:[];
  const [loading, setLoading] = useState(true);
  const selected = useMemo(() => names(value), [value]);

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

  // Keep the original comma-separated names contract for Catat and legacy edit.
  // A selected historic name is retained even if it is absent from the active roster.
  const options = useMemo(() => {
    const groups = new Map<string, Employee[]>();
    for (const employee of employees) {
      const key = employee.name.toLocaleLowerCase("id-ID");
      groups.set(key, [...(groups.get(key) ?? []), employee]);
    }
    return [...groups.entries()].map(([key,group]) => {
      const value = selected.find(name => name.toLocaleLowerCase("id-ID") === key) ?? group[0].name;
      return {value,label:value,hint:group.length>1?`Nama sama · ${group.map(e=>e.nrp).join(", ")}`:[group[0].nrp,group[0].jobTitle].filter(Boolean).join(" · ")};
    });
  }, [employees, selected]);
  return <MultiPicker label={label} value={selected} options={options} onChange={next=>onChange(next.join(", "))} emptyLabel="Pilih nama mekanik" searchPlaceholder="Cari nama / NRP" guidance="Centang semua mekanik yang terlibat. Karyawan aktif site ini saja." noResults={loading?"Memuat karyawan…":employees.length?"Mekanik tidak ditemukan.":"Belum ada karyawan aktif di site ini."}/>;
}
