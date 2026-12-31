import { useEffect, useMemo, useState } from "react";
import { MultiPicker } from "@/components/multi-picker";
import { getEmployees } from "@/lib/api";
import { useSiteKode } from "@/lib/role";
import type { MechanicRef } from "@/lib/mechanic-identity";

type Employee = { id: number; nrp: string; name: string; jobTitle: string; status: string; siteActive: boolean };

/** Multi-select by stable employee ID, never by name. Historical links are
 * retained even if the employee is no longer active, but cannot be added anew. */
export function MechanicPicker({ value, onChange, previous = [], label = "Nama mekanik" }: { value: number[]; onChange: (value: number[]) => void; previous?: readonly MechanicRef[]; label?: string }) {
  const site = useSiteKode();
  const [loaded, setLoaded] = useState<{site:string;employees:Employee[]}|null>(null);
  const employees=loaded?.site===site?loaded.employees:[];
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    setLoading(true);
    getEmployees({ data: { site } })
      .then((result) => {
        if (live && result.siteCode===site) setLoaded({site,employees:result.employees.filter((employee) => employee.status === "Aktif" && employee.siteActive)});
      })
      .catch(() => { if (live) setLoaded(null); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [site]);
  const options = useMemo(() => [
    ...employees.map(e=>({value:String(e.id),label:e.name+" · "+e.nrp,hint:e.jobTitle})),
    ...previous.filter(e=>value.includes(e.id)&&!employees.some(item=>item.id===e.id)).map(e=>({value:String(e.id),label:e.name+" · "+e.nrp,hint:"Riwayat (tidak tersedia di daftar aktif)"})),
  ], [employees,previous,value]);
  return <MultiPicker label={label} value={value.map(String)} options={options} onChange={next=>onChange(next.map(Number))} emptyLabel="Pilih nama mekanik" searchPlaceholder="Cari nama / NRP" guidance="Pilih berdasarkan NRP. Hanya karyawan aktif site ini dapat ditambahkan." noResults={loading?"Memuat karyawan…":employees.length?"Mekanik tidak ditemukan.":"Belum ada karyawan aktif di site ini."} unavailableLabel={id=>previous.find(e=>String(e.id)===id)?.name??"Mekanik belum tersedia"}/>;
}
