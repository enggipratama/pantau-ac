/** Unit category strings are identifiers in the active site's master. Never
 * manufacture a category from a spelling or a category in another site. */
type NamedCategory = { nama: string };

export const categoryNameKey = (name: string) => name.trim().replace(/\s+/g, " ").toUpperCase();

const CATEGORY_ALIASES = [
  ["WASH TRUCK", "WASHING TRUCK"],
  ["MANLIFT", "MAN LIFT"],
  ["LOWBOY", "LOWBOY TRUCK"],
  ["TOWER LIGHT", "TOWER LAMP"],
  ["WASTE TRUCK", "WASTE OIL TRUCK"],
] as const;
const aliases = new Map<string, readonly string[]>(
  CATEGORY_ALIASES.flatMap(group => group.map(name => [name, group] as const)),
);

type Match = { kind: "exact" | "alias"; name: string; candidates: string[] } |
  { kind: "empty" | "unknown" | "ambiguous"; name: ""; candidates: string[] };

function oneMatch(rows: readonly NamedCategory[], kind: "exact" | "alias"): Match {
  const names = [...new Set(rows.map(row => row.nama))];
  return names.length === 1 ? {kind,name:names[0],candidates:names} :
    {kind:names.length ? "ambiguous" : "unknown",name:"",candidates:names};
}

/** Prefer exact stored identity, then case/space-normalized identity, then
 * a known alias only if it resolves to exactly one member of this site. */
export function resolveUnitCategory(input: string, categories: readonly NamedCategory[]): Match {
  const key = categoryNameKey(input);
  if (!key) return {kind:"empty",name:"",candidates:[]};
  const literal = categories.filter(c => c.nama === input);
  if (literal.length) return oneMatch(literal,"exact");
  const exact = categories.filter(c => categoryNameKey(c.nama) === key);
  if (exact.length) return oneMatch(exact,"exact");
  const group = aliases.get(key);
  return oneMatch(group ? categories.filter(c => group.includes(categoryNameKey(c.nama))) : [],"alias");
}

// Match a complete word/phrase, not e.g. "DUMP TRUCK" inside a longer word.
const phraseIn = (text: string, phrase: string) => {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^A-Z0-9])${escaped}($|[^A-Z0-9])`).test(text);
};

/** Infer an equipment type's category, prioritising the longest specific
 * matching term over generic substrings. Unresolved ambiguity stays blank. */
export function inferUnitCategory(eqType: string, categories: readonly NamedCategory[]): string {
  const text = categoryNameKey(eqType);
  if (!text) return "";
  const resolved = resolveUnitCategory(eqType,categories);
  if (resolved.name) return resolved.name;
  if (resolved.kind === "ambiguous") return "";
  const hits: {nama:string;length:number;direct:boolean}[] = [];
  for (const c of categories) {
    const key = categoryNameKey(c.nama);
    if (!key) continue;
    const forms = aliases.get(key) ?? [key];
    for (const form of forms) {
      if (phraseIn(text, form)) hits.push({nama:c.nama,length:form.length,direct:form===key});
    }
  }
  hits.sort((a,b)=>b.length-a.length||Number(b.direct)-Number(a.direct));
  const best=hits[0];
  if (!best) return "";
  const names=[...new Set(hits.filter(h=>h.length===best.length&&h.direct===best.direct).map(h=>h.nama))];
  return names.length===1?names[0]:"";
}

/** Empty input for an existing record is a preserve operation. Unknown old
 * data is not silently changed; users can review it in Data Validation.
 * An explicitly supplied unknown or ambiguous label is always rejected. */
export function chooseUnitCategory(input:string, eqType:string, categories:readonly NamedCategory[], previous?:string): {ok:true;name:string} | {ok:false;error:string} {
  if (!categoryNameKey(input)) {
    // Existing blank column preserves the stored value, even incomplete legacy
    // data. A new unit needs an actual master match, not an incomplete record.
    if(previous!==undefined)return {ok:true,name:previous};
    const inferred=inferUnitCategory(eqType,categories);
    return inferred?{ok:true,name:inferred}:{ok:false,error:"Kategori wajib untuk unit baru. Pilih atau tambahkan kategori di Master Kategori site ini."};
  }
  const match=resolveUnitCategory(input,categories);
  if (match.name) return {ok:true,name:match.name};
  if (match.kind==="ambiguous") return {ok:false,error:`Kategori "${input.trim()}" ambigu (${match.candidates.join(", ")}). Pilih nama Master Kategori yang tepat.`};
  return {ok:false,error:`Kategori "${input.trim()}" tidak ada di Master Kategori site ini. Pilih atau tambahkan kategori terlebih dahulu.`};
}
