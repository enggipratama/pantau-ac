import { productionStandbyUrl } from "./deployment-boundary.ts";
import { pendingMigrations } from "../../scripts/migration-plan.mjs";

/** Which database backend is active. */
export type DbSource = "neon" | "pglite";

// An empty/whitespace DATABASE_URL (an easy misconfig in deploy UIs) must mean
// "unset" — otherwise production would silently run on the PGLite fallback.
const rawDatabaseUrl =
  typeof process !== "undefined" ? process.env.DATABASE_URL : undefined;
const databaseUrl =
  rawDatabaseUrl && rawDatabaseUrl.trim() ? rawDatabaseUrl : undefined;
const rawStandbyUrl = typeof process !== "undefined" ? productionStandbyUrl() : undefined;
const standbyUrl = rawStandbyUrl?.trim() && rawStandbyUrl.trim() !== databaseUrl ? rawStandbyUrl.trim() : undefined;
// Failover hanya produksi: env standby juga ada di Preview, development tidak boleh menyentuh data produksi Prisma.
export const dbFailoverEnabled = Boolean(databaseUrl && standbyUrl && process.env.VERCEL_ENV === "production");

/**
 * Active backend: real **Neon** when `DATABASE_URL` is set (deployed / configured
 * sandbox), otherwise a local embedded **PGLite** (Postgres compiled to WASM) so
 * the app has a working database even with nothing configured — the live preview
 * included. Swap in Neon later by just setting `DATABASE_URL`; no code changes.
 */
export const dbSource: DbSource = databaseUrl ? "neon" : "pglite";

/**
 * Minimal shared SQL surface, satisfied by both Neon and PGLite. Both the
 * tagged-template and `.query()` forms resolve to an array of row objects:
 *
 *   const sql = await getSql();
 *   const rows = await sql`select * from todos where id = ${id}`; // parameterized
 *   const rows2 = await sql.query("select * from todos where id = $1", [id]);
 */
export interface Sql {
  <T = Record<string, unknown>>(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): Promise<T[]>;
  query<T = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ): Promise<T[]>;
}

/**
 * Init state lives on globalThis as promises: dev HMR creates new instances of
 * this module, and two instances racing module-level state would open a second
 * pool or run two concurrent PGLite migration passes (whose duplicate
 * `_migrations` insert rejects — and would get memoized, poisoning every later
 * `getSql()`). A failed init clears its slot so the next call retries.
 */
const globalRef = globalThis as typeof globalThis & {
  __pgSqlPromise__?: Promise<Sql>;
  __pgliteInstance__?: Promise<import("@electric-sql/pglite").PGlite>;
  __pgliteMigrateChain__?: Promise<void>;
  __pgPool__?: import("pg").Pool;
  __pgStandbyPool__?: import("pg").Pool;
  __dbFailover__?: { active: "primary" | "standby"; downUntil: number; stickyStandby: boolean; markerChecked: boolean };
};

/**
 * Result-type parity: Postgres sends every value as text plus a type OID — the
 * JS value is the DRIVER's parsing choice, and pg and PGLite disagree (pg:
 * int8 -> string, date -> local-midnight Date; PGLite: int8 -> BigInt, which
 * JSON.stringify rejects, date -> UTC Date). Normalize both so preview and
 * production return identical, JSON-safe shapes:
 *   int8/bigint (incl. count(*)) -> number (past 2^53 loses precision — cast
 *                                   `::text` if you ever need huge integers)
 *   date                         -> 'YYYY-MM-DD' string
 *   interval                     -> Postgres interval text
 * numeric already comes back as a string on both (arbitrary precision).
 */
const OID_INT8 = 20;
const OID_DATE = 1082;
const OID_INTERVAL = 1186;
const identity = (v: string) => v;

type Run = <T>(text: string, params: unknown[]) => Promise<T[]>;

/** Wrap a query runner in the tagged-template + `.query()` `Sql` surface. */
function toSql(run: Run): Sql {
  const sql = (async <T = Record<string, unknown>>(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): Promise<T[]> => {
    // Rebuild with $1, $2, … placeholders so values stay parameterized.
    let text = strings[0];
    for (let i = 0; i < values.length; i += 1) text += `$${i + 1}${strings[i + 1]}`;
    return run<T>(text, values);
  }) as unknown as Sql;
  sql.query = <T = Record<string, unknown>>(text: string, params: unknown[] = []) =>
    run<T>(text, params);
  return sql;
}


export type DbFailoverState = { enabled: boolean; active: "primary" | "standby" | "pglite"; stickyStandby: boolean };
function failoverState() { globalRef.__dbFailover__ ??= { active: "primary", downUntil: 0, stickyStandby: false, markerChecked: false }; return globalRef.__dbFailover__; }
export function getDbFailoverState(): DbFailoverState { if (!databaseUrl) return { enabled: false, active: "pglite", stickyStandby: false }; const st = failoverState(); return { enabled: dbFailoverEnabled, active: dbFailoverEnabled ? st.active : "primary", stickyStandby: st.stickyStandby }; }
export function isDbConnectionError(err: unknown): boolean {
  const e = err as { code?: string; message?: string };
  if (["ECONNRESET","ECONNREFUSED","ETIMEDOUT","EPIPE","ENOTFOUND","EAI_AGAIN","08001","08006","08004","57P03","53300"].includes(e?.code ?? "")) return true;
  return /network transfer|quota|endpoint.*disabled|connection terminated|connection timeout|timeout expired|compute.*suspend|too many connections/i.test(e?.message ?? "");
}
export function isReadOnlySql(text: string): boolean { return /^\s*(--[^\n]*\n\s*)*select\b/i.test(text); }
async function makePool(url: string) { const { Pool, types } = await import("pg"); types.setTypeParser(OID_INT8, Number); types.setTypeParser(OID_DATE, identity); types.setTypeParser(OID_INTERVAL, identity); return new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 5_000, query_timeout: 15_000 }); }
async function primaryPool() { globalRef.__pgPool__ ??= await makePool(databaseUrl!); return globalRef.__pgPool__; }
async function standbyPool() { if (!standbyUrl) throw new Error("Database cadangan belum dikonfigurasi"); globalRef.__pgStandbyPool__ ??= await makePool(standbyUrl); return globalRef.__pgStandbyPool__; }
async function markStandbyWrite() {
  const st = failoverState(); if (st.stickyStandby) return; st.stickyStandby = true;
  try { const pool = await standbyPool(); await pool.query("create table if not exists _failover_state (id int primary key, first_write_at timestamptz not null default now(), last_write_at timestamptz not null default now())"); await pool.query("insert into _failover_state(id) values(1) on conflict(id) do update set last_write_at=now()"); } catch { /* marker gagal tidak boleh menggagalkan tulisan pengguna; sticky di proses ini tetap aktif */ }
}
async function standbyHasWrites(): Promise<boolean> {
  const st = failoverState(); if (st.stickyStandby) return true; if (st.markerChecked) return false; st.markerChecked = true;
  try { const pool = await standbyPool(); const r = await pool.query("select 1 from _failover_state where id=1"); if (r.rowCount) { st.stickyStandby = true; return true; } } catch { /* tabel belum ada = belum ada tulisan failover */ }
  return false;
}
/** Pool aktif untuk auth + aplikasi. Neon gagal -> Prisma; setelah ada tulisan di Prisma, tetap di Prisma sampai rekonsiliasi manual agar sinkron harian tidak menimpa data. */
export async function getActivePool(): Promise<import("pg").Pool> {
  if (!dbFailoverEnabled) return primaryPool();
  const st = failoverState();
  if (st.active === "standby") {
    if (!st.stickyStandby && Date.now() >= st.downUntil) {
      if (await standbyHasWrites()) return standbyPool();
      try { const pool = await primaryPool(); await pool.query("select 1"); st.active = "primary"; return pool; }
      catch { st.downUntil = Date.now() + 60_000; }
    }
    return standbyPool();
  }
  return primaryPool();
}
export async function notePrimaryFailure() { if (!dbFailoverEnabled) return; const st = failoverState(); st.active = "standby"; st.downUntil = Date.now() + 60_000; }
export async function runWithFailover<T>(text: string, run: (pool: import("pg").Pool) => Promise<T>): Promise<T> {
  const pool = await getActivePool(); const st = failoverState();
  try { const out = await run(pool); if (dbFailoverEnabled && st.active === "standby" && !isReadOnlySql(text)) await markStandbyWrite(); return out; }
  catch (err) {
    if (dbFailoverEnabled && st.active === "primary" && isDbConnectionError(err)) {
      await notePrimaryFailure();
      // Hanya baca yang diulang. Tulisan yang gagal tidak diulang karena bisa saja sudah commit di Neon; percobaan berikutnya otomatis ke Prisma.
      if (isReadOnlySql(text)) return run(await standbyPool());
    }
    throw err;
  }
}

function createNeonSql(): Promise<Sql> {
  globalRef.__pgSqlPromise__ ??= (async () => {
    // Regular Postgres driver: node-postgres (`pg`) — works directly with Neon's
    // pooled endpoint. One pool per process; warm serverless instances reuse it.
    await primaryPool();
    return toSql(async <T>(text: string, params: unknown[]) => runWithFailover(text, async (pool) => {
      const res = await pool.query(text, params);
      return res.rows as T[];
    }));
  })().catch((err) => {
    globalRef.__pgSqlPromise__ = undefined;
    throw err;
  });
  return globalRef.__pgSqlPromise__;
}

async function createPgliteSql(): Promise<Sql> {
  // One PGLite instance per process, shared across HMR. Files live in
  // .data/pglite so catatan survives a dev-server restart. Neon is used instead
  // when DATABASE_URL is set.
  globalRef.__pgliteInstance__ ??= (async () => {
    const { mkdirSync } = await import("node:fs");
    const { PGlite } = await import("@electric-sql/pglite");
    // PGLITE_DATA_DIR lets tests and smoke runs use a throwaway database.
    const dataDir = process.env.PGLITE_DATA_DIR || "/workspace/.data/pglite";
    mkdirSync(dataDir, { recursive: true });
    const pg = new PGlite(dataDir, {
      parsers: {
        [OID_INT8]: Number,
        [OID_DATE]: identity,
        [OID_INTERVAL]: identity,
      },
    });
    await pg.waitReady;
    await pg.exec(
      "create table if not exists _migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    return pg;
  })().catch((err) => {
    globalRef.__pgliteInstance__ = undefined;
    throw err;
  });
  const pg = await globalRef.__pgliteInstance__;

  // Apply migrations/ (the single schema source) so preview matches production.
  // SQL is inlined by the bundler via import.meta.glob (no runtime fs); applied
  // files are tracked in _migrations. The glob does not descend, so the opt-in
  // auth schema under migrations/auth/ stays out. Runs once per module instance
  // — so an HMR reload after adding a migration file applies it live — with
  // passes serialized on a global chain so concurrent callers never
  // double-apply.
  const migrate = async (): Promise<void> => {
    const migrations = import.meta.glob("/migrations/*.sql", {
      query: "?raw",
      import: "default",
      eager: true,
    }) as Record<string, string>;
    const doneRows = await pg.query<{ name: string }>(
      "select name from _migrations",
    );
    const done = doneRows.rows.map((r) => r.name);
    for (const { name, path } of pendingMigrations(Object.keys(migrations), done)) {
      // Apply + record atomically (parity with scripts/migrate.mjs) so a failed
      // statement can't leave a file half-applied but untracked.
      await pg.transaction(async (tx) => {
        await tx.exec(migrations[path]);
        await tx.query("insert into _migrations (name) values ($1)", [name]);
      });
    }
  };
  const pass = (globalRef.__pgliteMigrateChain__ ?? Promise.resolve())
    .catch(() => undefined) // an earlier failed pass must not wedge the chain
    .then(migrate);
  globalRef.__pgliteMigrateChain__ = pass;
  await pass;

  return toSql(async <T>(text: string, params: unknown[]) => {
    const result = await pg.query<T>(text, params);
    return result.rows;
  });
}

let sqlPromise: Promise<Sql> | null = null;

async function createSql(): Promise<Sql> {
  if (typeof window !== "undefined") {
    throw new Error(
      "@/lib/db is server-only — call getSql() from a createServerFn handler " +
        "or a server route loader, never from client code.",
    );
  }
  return dbSource === "neon" ? createNeonSql() : createPgliteSql();
}

/**
 * Get the shared, **server-only** SQL client. Neon when `DATABASE_URL` is set,
 * otherwise the local PGLite fallback. Memoized — safe to call per request.
 *
 * Schema comes from `migrations/*.sql`, auto-applied before the first query on
 * both backends — define tables there, never inline in server functions.
 */
export function getSql(): Promise<Sql> {
  sqlPromise ??= createSql().catch((err) => {
    sqlPromise = null; // don't memoize failures — let the next call retry
    throw err;
  });
  return sqlPromise;
}

/**
 * The shared PGLite instance (preview only), with `migrations/*.sql` applied.
 * Lets Better Auth persist to the SAME embedded DB as app data in preview (via a
 * Kysely dialect). Throws when `DATABASE_URL` is set (that path uses Neon).
 */
export async function getPglite(): Promise<import("@electric-sql/pglite").PGlite> {
  if (dbSource !== "pglite") {
    throw new Error("getPglite() is only available on the PGLite fallback (no DATABASE_URL)");
  }
  await getSql();
  const pg = await globalRef.__pgliteInstance__;
  if (!pg) throw new Error("PGLite instance failed to initialize");
  return pg;
}

/**
 * Finish DB bootstrap before the server handles traffic.
 *
 * - **PGLite** (preview / no `DATABASE_URL`): open the on-disk DB in
 *   `.data/pglite` and apply `migrations/*.sql`. Idempotent — concurrent callers
 *   share one promise.
 * - **Neon**: no-op (pool is created lazily on first query).
 *
 * Vite `configureServer` awaits this at dev startup; production imports of this
 * module kick it off immediately (see bottom of file).
 */
export function ensureDbReady(): Promise<void> {
  if (dbSource !== "pglite") return Promise.resolve();
  return getSql().then(() => undefined);
}

// Server-only eager start: kick PGLite bootstrap as soon as this module loads in
// Node. Client bundles never hit this path (`getSql` throws in the browser).
const globalBoot = globalThis as typeof globalThis & {
  __pgBootstrapPromise__?: Promise<void>;
};
if (typeof window === "undefined" && dbSource === "pglite") {
  globalBoot.__pgBootstrapPromise__ ??= ensureDbReady().catch((err) => {
    globalBoot.__pgBootstrapPromise__ = undefined;
    console.error("[db] PGLite bootstrap failed:", err);
    throw err;
  });
}

/**
 * Run `fn` inside ONE database transaction: everything it writes commits
 * together, or nothing does (any throw rolls back and re-throws). `fn` must use
 * the `tx` client it is handed, never the shared `getSql()` client — on PGLite a
 * second query outside the open transaction would wait on it forever.
 */
export async function withTransaction<T>(fn: (tx: Sql) => Promise<T>): Promise<T> {
  await getSql();
  if (dbSource === "neon") {
    let pool = await getActivePool();
    let client;
    try { client = await pool.connect(); }
    catch (err) {
      // Belum ada tulisan di transaksi ini, aman pindah pool.
      if (dbFailoverEnabled && failoverState().active === "primary" && isDbConnectionError(err)) { await notePrimaryFailure(); pool = await standbyPool(); client = await pool.connect(); }
      else throw err;
    }
    try {
      await client.query("begin");
      const tx = toSql(async <R>(text: string, params: unknown[]) => {
        const res = await client.query(text, params);
        return res.rows as R[];
      });
      const out = await fn(tx);
      await client.query("commit");
      if (dbFailoverEnabled && failoverState().active === "standby") await markStandbyWrite();
      return out;
    } catch (err) {
      await client.query("rollback").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
  const pg = await getPglite();
  return pg.transaction(async (inner) =>
    fn(
      toSql(async <R>(text: string, params: unknown[]) => {
        const result = await inner.query<R>(text, params);
        return result.rows;
      }),
    ),
  );
}

/** Pool untuk Better Auth dengan failover yang sama seperti data aplikasi. */
export function makeFailoverPool(PoolClass: typeof import("pg").Pool, primaryUrl: string) {
  class FailoverPool extends PoolClass {
    override async query(...args: never[]) {
      const text = typeof args[0] === "string" ? args[0] : (args[0] as { text?: string })?.text ?? "";
      return runWithFailover(text, (pool) => (pool.query as (...a: never[]) => Promise<never>)(...args));
    }
    override async connect(...args: never[]) {
      const pool = await getActivePool();
      try { return await (pool.connect as (...a: never[]) => Promise<never>)(...args); }
      catch (err) {
        if (dbFailoverEnabled && failoverState().active === "primary" && isDbConnectionError(err)) { await notePrimaryFailure(); const standby = await standbyPool(); return (standby.connect as (...a: never[]) => Promise<never>)(...args); }
        throw err;
      }
    }
  }
  return new FailoverPool({ connectionString: primaryUrl, max: 1 });
}
