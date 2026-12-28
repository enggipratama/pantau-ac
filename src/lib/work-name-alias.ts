/** Narrow aliases for established job names, not broad work classifications. */
const normalize = (value: string) => value.trim().toUpperCase().replace(/\s+/g, " ");
const groups = [
  ["PS1", "PS 1", "PS250", "PS 250", "PS1 (250 HM)", "PS 1 (250 HM)"],
  ["PS2", "PS 2", "PS500", "PS 500", "PS2 (500 HM)", "PS 2 (500 HM)"],
  ["PS3", "PS 3", "PS1000", "PS 1000", "PS3 (1000 HM)", "PS 3 (1000 HM)"],
  ["PS4", "PS 4", "PS2000", "PS 2000", "PS4 (2000 HM)", "PS 4 (2000 HM)"],
  ["GOH", "GENERAL OVERHAUL", "GENERAL OVERHOUL", "GENERAL OVERHAUL (GOH)", "GENERAL OVERHOUL (GOH)"],
  ["PI", "PERIODIC INSPECTION", "PERIODICAL INSPECTION", "PERIODIC INSPECTION (PI)", "PERIODICAL INSPECTION (PI)"],
] as const;
const key = (value: string) => normalize(value).replace(/\s+/g, "");
const aliasIndex = new Map(groups.flatMap((group,index) => group.map(name => [key(name),index] as const)));

/** Match exact name first, then unique normalized name, then unique known alias.
 * Never silently select between two different jobs in the current site's master. */
export function resolveWorkName(value: string, names: readonly string[]): { name: string | null; ambiguous: boolean } {
  const input = value.trim();
  const exact = names.find(name => name === input);
  if (exact !== undefined) return { name: exact, ambiguous: false };
  const normalized = names.filter(name => normalize(name) === normalize(input));
  if (normalized.length) return {name: normalized.length === 1 ? normalized[0] : null, ambiguous: normalized.length > 1};
  const alias = aliasIndex.get(key(input));
  const matches = alias === undefined ? [] : names.filter(name => aliasIndex.get(key(name)) === alias);
  return {name: matches.length === 1 ? matches[0] : null, ambiguous: matches.length > 1};
}

export function workAliases(name: string): string {
  const alias = aliasIndex.get(key(name));
  return alias === undefined ? "" : groups[alias].join(" ");
}

export function matchesWorkName(name: string, query: string): boolean {
  const q = normalize(query);
  const queryAlias=aliasIndex.get(key(q)), nameAlias=aliasIndex.get(key(name));
  if(queryAlias!==undefined && nameAlias!==undefined) return queryAlias===nameAlias;
  return normalize(name + " " + workAliases(name)).includes(q);
}
