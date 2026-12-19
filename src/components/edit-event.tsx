import { MechanicPicker } from "@/components/mechanic-picker";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Field, Modal, Picker } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/date-picker";
import { Button } from "@/components/button";
import { Alert } from "@/components/alert";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { showToast } from "@/lib/toast";
import { adminErrorMessage, useSiteKode } from "@/lib/role";
import { deleteEvent, updateEvent } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { EventRec } from "@/lib/engine";

type Failure = { title: string; text: string };
function failureOf(err: unknown): Failure {
  const text = adminErrorMessage(err);
  return text.startsWith("Gagal tersimpan")
    ? { title: "Gagal tersimpan, coba lagi", text: "Periksa sinyal lalu tekan Simpan lagi. Isian tidak hilang." }
    : { title: "Tidak bisa disimpan", text };
}

export function EditEvent({
  event,
  components,
  problems,
  today,
  onClose,
  onSaved,
}: {
  event: EventRec;
  components: string[];
  problems: string[];
  today: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const site = useSiteKode();
  const [tanggal, setTanggal] = useState(event.tanggal);
  const [hm, setHm] = useState(event.hm == null ? "" : String(event.hm));
  const [komponen, setKomponen] = useState(event.komponen ?? "");
  const [mechanicName, setMechanicName] = useState(event.mechanicNameDisplay ?? event.mechanicName ?? "");
  const [problem, setProblem] = useState(event.problem ?? "");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return (
    <Modal open title={`Ubah ${event.cn}`} description={event.jenis === "UPDATE HM" ? "Catatan angka HM" : (event.komponen ?? undefined)} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          if (saving) return;
          setSaving(true);
          setFailure(null);
          void updateEvent({
            data: {
              site,
              id: event.id,
              tanggal,
              hm: hm === "" ? null : Number(hm),
              komponen: event.jenis === "GANTI KOMPONEN" ? komponen : null,
              problem: event.jenis === "GANTI KOMPONEN" ? problem : null,
              mechanicName: event.jenis === "GANTI KOMPONEN" ? mechanicName : null,
            },
          }).then(
            async (result) => {
              if (!result.ok) {
                setSaving(false);
                setFailure({ title: "Belum bisa disimpan", text: result.message });
                return;
              }
              await onSaved();
              showToast("Perubahan tersimpan.");
            },
            (err: unknown) => {
              setSaving(false);
              setFailure(failureOf(err));
            },
          );
        }}
      >
        {failure ? (
          <Alert tone="danger" title={failure.title}>
            {failure.text}
          </Alert>
        ) : null}
        <DatePicker label="Tanggal" value={tanggal} max={today} onChange={setTanggal} />
        <Field label="Angka HM unit">
          <Input inputMode="numeric" placeholder="Isi angka HM" value={hm === "" ? "" : Number(hm).toLocaleString("id-ID")} onChange={(item) => setHm(item.target.value.replace(/[^\d]/g, ""))} />
        </Field>
        {event.jenis === "GANTI KOMPONEN" && (
          <>
            <div className="min-w-0" role="group" aria-label="Nama mekanik">
                <span className="mb-1 block text-[13px] font-medium text-ink">Nama mekanik</span>
                <MechanicPicker value={mechanicName} onChange={setMechanicName} />
              </div>
            <Picker
              label="Komponen"
              value={komponen}
              placeholder="Pilih komponen"
              options={components.map((name) => ({ value: name, label: name }))}
              onChange={setKomponen}
            />
            <Picker
              label="Kerusakan"
              value={problem}
              placeholder="Pilih kerusakan"
              options={problems.map((name) => ({ value: name, label: name }))}
              onChange={setProblem}
            />
          </>
        )}
        <div className="grid grid-cols-2 items-stretch gap-2 border-t border-line pt-3 [&>*]:min-w-0 lg:flex lg:items-stretch lg:[&_button]:w-auto lg:[&_button]:min-w-32 lg:[&_button]:px-3 lg:[&>*]:flex-none [&_button]:h-full [&_button]:min-h-10 [&_button]:w-full [&_button]:justify-center [&_button]:whitespace-nowrap sm:[&_button]:min-h-9">
          <Button type="button" variant="dangerSoft" className="col-span-2 lg:order-first lg:mr-auto" onClick={() => setConfirming(true)}>
            <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" /> Hapus catatan
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Simpan perubahan
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={confirming}
        busy={deleting}
        title={`Hapus catatan ${event.cn} tanggal ${formatDate(event.tanggal).replace(/ /g, "\u00a0")}?`}
        description="Catatan yang dihapus tidak bisa dikembalikan."
        onOpenChange={setConfirming}
        onConfirm={() => {
          setDeleting(true);
          setFailure(null);
          deleteEvent({ data: { site, id: event.id } }).then(
            async (result) => {
              setDeleting(false);
              setConfirming(false);
              if (!result.ok) {
                setFailure({ title: "Tidak bisa dihapus", text: result.message });
                return;
              }
              await onSaved();
              showToast(`Catatan ${event.cn} ${formatDate(event.tanggal)} dihapus.`);
            },
            (err: unknown) => {
              setDeleting(false);
              setConfirming(false);
              setFailure(failureOf(err));
            },
          );
        }}
      />
    </Modal>
  );
}
