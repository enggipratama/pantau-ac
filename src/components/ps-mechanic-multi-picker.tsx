import { MultiPicker, type MultiPickerOption } from "@/components/multi-picker";

export function PsMechanicMultiPicker({value,options,onChange,label}:{value:string[];options:MultiPickerOption[];onChange:(value:string[])=>void;label:string}) {
  return <MultiPicker label={label} value={value} options={options} onChange={onChange} emptyLabel="Belum ditentukan" searchPlaceholder="Cari nama / NRP" guidance="Centang semua mekanik yang terlibat." noResults="Mekanik tidak ditemukan." unavailableLabel={id=>`Mekanik nonaktif #${id}`}/>;
}
