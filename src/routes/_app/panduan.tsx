import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDownToLine, ArrowUpRight, BookOpenText, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { SectionCard, Picker } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { buttonClass } from "@/lib/button-style";
import { useAppContext, useIsAdmin } from "@/lib/role";
import { pageTitle } from "@/lib/page-title";
import guide from "@/lib/guide-content.json";

export const Route = createFileRoute("/_app/panduan")({
  head: ({ matches }) => pageTitle(matches, "Panduan"),
  component: Panduan,
});

type Chapter = (typeof guide.chapters)[number];
const links = {
  "/": "/", "/input": "/input", "/monitoring": "/monitoring", "/hm": "/hm",
  "/planning-service": "/planning-service", "/backlog": "/backlog",
  "/kebutuhan-part": "/kebutuhan-part", "/tren": "/tren", "/master": "/master",
  "/karyawan": "/karyawan", "/chat": "/chat", "/pengaturan": "/pengaturan",
  "/semua-site": "/semua-site",
} as const;
const options = guide.chapters.map((chapter, index) => ({ value: chapter.id, label: `${index + 1}. ${chapter.title}` }));
const normalize = (text: string) => text.toLocaleLowerCase("id-ID").normalize("NFD").replace(/\p{Diacritic}/gu, "");
const searchText = (chapter: Chapter) => normalize([chapter.title, chapter.intro, chapter.example, ...chapter.groups.flatMap(group => [group.title, ...group.rows.flatMap(row => [row.label, row.text])])].join(" "));

function ChapterContent({ chapter, index }: { chapter: Chapter; index: number }) {
  const app = useAppContext();
  const admin = useIsAdmin();
  const link = links[chapter.route as keyof typeof links];
  const canOpen = link && (link !== "/input" || admin) && (link !== "/pengaturan" || app.isSuperAdmin) && (link !== "/semua-site" || app.canCompare);
  return (
    <article id="guide-chapter" aria-labelledby="guide-chapter-title" className="min-w-0 scroll-mt-28 space-y-2">
      <SectionCard className="h-auto" title={
        <span id="guide-chapter-title" className="flex min-w-0 items-start gap-2 text-base font-semibold text-ink">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-soft text-xs font-mono text-steel">{index + 1}</span>
          <span className="min-w-0 break-words">{chapter.title}</span>
        </span>
      }>
        <p className="max-w-[88ch] break-words text-sm leading-relaxed text-muted">{chapter.intro}</p>
        {canOpen ? <Link to={link} className={buttonClass("secondary") + " mt-2 inline-flex w-fit max-w-full items-center gap-1.5"}>Buka halaman <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" /></Link> : null}
        <div className="mt-3 min-w-0 space-y-3">
          {chapter.groups.map(group => <section key={group.title} className="min-w-0">
            <h3 className="mb-1.5 text-[13px] font-semibold text-steel">{group.title}</h3>
            <dl className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-soft/30">
              {group.rows.map(({ label, text }) => <div key={label} className="grid min-w-0 gap-1 px-2.5 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)] sm:gap-3">
                <dt className="min-w-0 break-words text-[13px] font-semibold leading-snug text-ink">{label}</dt>
                <dd className="min-w-0 break-words text-[13px] leading-relaxed text-muted">{text}</dd>
              </div>)}
            </dl>
          </section>)}
          {chapter.example ? <aside className="rounded-xl border border-steel/25 bg-soft px-3 py-2 text-[13px] leading-relaxed text-ink"><p className="mb-0.5 text-xs font-semibold text-steel">Contoh ilustrasi</p><p className="break-words">{chapter.example}</p></aside> : null}
        </div>
      </SectionCard>
    </article>
  );
}

function Panduan() {
  const [selected, setSelected] = useState(guide.chapters[0].id);
  const [query, setQuery] = useState("");
  const index = Math.max(0, guide.chapters.findIndex(chapter => chapter.id === selected));
  const chapter = guide.chapters[index];
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const matches = terms.length ? guide.chapters.filter(c => terms.every(term => searchText(c).includes(term))) : [];
  const select = (id: string) => { setSelected(id); setQuery(""); };
  const navigateChapter = (id: string) => {
    select(id);
    requestAnimationFrame(() => document.getElementById("guide-chapter")?.scrollIntoView({ block: "start" }));
  };
  return (
    <div className="min-w-0 space-y-2 pb-3">
      <PageHeader icon={BookOpenText} title="Panduan penggunaan" description={`Fungsi menu, arti grafik, cara input dan contoh. Diperbarui ${guide.version}.`}
        actions={<a href="/panduan-pantau-ac.pdf" download className={buttonClass("primary") + " gap-1.5"}><ArrowDownToLine className="size-4 shrink-0" aria-hidden="true" />Unduh PDF panduan</a>} />
      <section className="grid min-w-0 items-end gap-2 rounded-xl border border-line bg-card p-2.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" aria-label="Cari topik panduan">
        <div className="min-w-0">
          <label htmlFor="guide-search" className="mb-1 block text-xs font-semibold text-ink">Cari panduan</label>
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input id="guide-search" type="text" role="searchbox" placeholder="Cari: HM, grafik, MCU, PS…" value={query} onChange={event => setQuery(event.target.value)} className="pl-8 pr-8" />
            {query ? <button type="button" onClick={() => setQuery("")} aria-label="Hapus pencarian" className="absolute right-0 top-0 grid h-full w-8 place-items-center text-muted hover:text-ink"><X className="size-4" /></button> : null}
          </div>
        </div>
        <Picker label="Topik panduan" value={selected} options={options} onChange={select} />
      </section>
      {terms.length ? <SectionCard className="h-auto" title={`Hasil pencarian (${matches.length} topik)`}>
        {matches.length ? <div className="divide-y divide-line">
          {matches.map(c => <button key={c.id} type="button" onClick={() => navigateChapter(c.id)} className="flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-soft">
            <span className="min-w-0 flex-1 break-words"><span className="block text-sm font-semibold">{c.title}</span><span className="mt-0.5 block text-xs text-muted">{c.groups.flatMap(g => g.rows).filter(r => terms.some(t => normalize(r.label + " " + r.text).includes(t))).slice(0, 2).map(r => r.label).join(" · ") || c.intro}</span></span>
            <ChevronRight className="size-4 shrink-0 text-steel" aria-hidden="true" />
          </button>)}
        </div> : <EmptyState compact message="Tidak ada topik sesuai pencarian." />}
      </SectionCard> :
      <div className="grid min-w-0 items-start gap-2 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
        <nav aria-label="Daftar topik panduan" className="hidden min-w-0 rounded-xl border border-line bg-card p-1.5 lg:block lg:max-h-[min(75vh,42rem)] lg:overflow-y-auto">
          <p className="px-2 py-1.5 text-xs font-semibold text-muted">{guide.chapters.length} topik</p>
          <ol className="space-y-0.5">
            {guide.chapters.map((c, i) => <li key={c.id}>
              <button type="button" aria-current={c.id === selected ? "step" : undefined} onClick={() => navigateChapter(c.id)} className={`flex min-h-8 w-full min-w-0 items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-steel ${c.id === selected ? "bg-steel text-steel-ink" : "text-ink hover:bg-soft"}`}>
                <span className="w-5 shrink-0 font-mono opacity-80">{i + 1}</span><span className="min-w-0 break-words">{c.title}</span>
              </button>
            </li>)}
          </ol>
        </nav>
        <div className="min-w-0 space-y-2">
          <ChapterContent chapter={chapter} index={index} />
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-card p-2" aria-label="Navigasi topik">
            <Button variant="secondary" onClick={() => navigateChapter(guide.chapters[index - 1].id)} disabled={index === 0}><ChevronLeft className="size-4" aria-hidden="true" />Sebelumnya</Button>
            <span className="text-xs tabular-nums text-muted">{index + 1} / {guide.chapters.length} topik</span>
            <Button variant="secondary" onClick={() => navigateChapter(guide.chapters[index + 1].id)} disabled={index === guide.chapters.length - 1}>Berikutnya<ChevronRight className="size-4" aria-hidden="true" /></Button>
          </div>
        </div>
      </div>}
    </div>
  );
}
