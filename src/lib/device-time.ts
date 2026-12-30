// Only for display of real instants. Date-only operational records, deadlines,
// report periods and audit logs must keep their existing site/WITA semantics.
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export function deviceZoneLabel(date: Date, timeZone = deviceTimeZone()): string {
  switch (timeZone) {
    case "Asia/Jakarta":
    case "Asia/Pontianak": return "WIB";
    case "Asia/Makassar":
    case "Asia/Ujung_Pandang": return "WITA";
    case "Asia/Jayapura": return "WIT";
  }
  // Outside Indonesia, show the actual offset (including DST and fractional zones).
  const offset = new Intl.DateTimeFormat("en-GB", {timeZone, timeZoneName:"shortOffset"})
    .formatToParts(date).find(part => part.type === "timeZoneName")?.value;
  return offset?.replace("GMT", "UTC").replace(/^UTC[+-]0(?::00)?$/, "UTC") || "UTC";
}

export function deviceClock(date: Date, options: { seconds?: boolean; longDate?: boolean; timeZone?: string } = {}) {
  const timeZone = options.timeZone ?? deviceTimeZone();
  return {
    time: new Intl.DateTimeFormat("en-GB", {
      timeZone, hour:"2-digit", minute:"2-digit", ...(options.seconds ? {second:"2-digit"} : {}), hourCycle:"h23",
    }).format(date),
    date: new Intl.DateTimeFormat("id-ID", {
      timeZone, weekday:options.longDate ? "long" : "short", day:"numeric", month:options.longDate ? "long" : "short", year:"numeric",
    }).format(date),
    zone: deviceZoneLabel(date, timeZone),
  };
}

export function deviceTimestamp(value: string | null | undefined, options: { date?: boolean; zone?: boolean; year?: boolean; timeZone?: string } = {}): string {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  const timeZone = options.timeZone ?? deviceTimeZone();
  const clock = new Intl.DateTimeFormat("en-GB", {timeZone, hour:"2-digit", minute:"2-digit", hourCycle:"h23"}).format(date);
  const day = options.date ? new Intl.DateTimeFormat("id-ID", {
    timeZone, day:"numeric", month:"short", ...(options.year ? {year:"numeric"} : {}),
  }).format(date) + " · " : "";
  return day + clock + (options.zone ? " " + deviceZoneLabel(date,timeZone) : "");
}
