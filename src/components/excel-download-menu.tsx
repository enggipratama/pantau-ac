import { Download } from "lucide-react";
import { ActionPopoverItem } from "@/components/ui/popover";

/** Only download actions in Monitoring. Keep this independent of workbook generation. */
export function ExcelDownloadMenu({ onDownload, onDownloadAll }: {
  onDownload: () => void;
  onDownloadAll?: () => void;
}) {
  return <div className="grid min-w-0 gap-0.5">
    <ActionPopoverItem icon={<Download />} aria-label="Unduh Excel yang tampil" onClick={onDownload}>
      {onDownloadAll ? "Unduh hasil filter" : "Unduh Excel"}
    </ActionPopoverItem>
    {onDownloadAll ? <ActionPopoverItem icon={<Download />} aria-label="Unduh semua data site yang dipilih" onClick={onDownloadAll}>Unduh semua data</ActionPopoverItem> : null}
  </div>;
}
