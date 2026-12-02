import { readFile } from "node:fs/promises";
import postgres from "postgres";

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--bootstrap")) {
  throw new Error("Uso: bun run db:migrate [--bootstrap]");
}
const bootstrap = args[0] === "--bootstrap";
const connection = process.env.DATABASE_URL;
if (!connection) {
  throw new Error("Configure DATABASE_URL no ambiente para aplicar a migração.");
}
let host;
try {
  host = new URL(connection).hostname;
} catch {
  throw new Error("DATABASE_URL deve conter uma URL de conexão PostgreSQL válida.");
}
if (host === "lovable.cloud" || host.endsWith(".lovable.cloud")) {
  throw new Error("Use a conexão de um projeto Supabase independente.");
}

const base = "0000_migration.sql";
const migrations = [
  ["202611060001_giro_community.sql", "../supabase/migrations/202611060001_giro_community.sql"],
  ["202611060002_guest_news_limit.sql", "../supabase/migrations/202611060002_guest_news_limit.sql"],
  ["202612010001_giro_topic_feed.sql", "../supabase/migrations/202612010001_giro_topic_feed.sql"],
  ["202612010002_giro_occurrences.sql", "../supabase/migrations/202612010002_giro_occurrences.sql"],
  [
    "202612020001_giro_occurrence_reads.sql",
    "../supabase/migrations/202612020001_giro_occurrence_reads.sql",
  ],
  [
    "202612020002_giro_occurrence_notes.sql",
    "../supabase/migrations/202612020002_giro_occurrence_notes.sql",
  ],
  [
    "202612020003_giro_metrics_overview.sql",
    "../supabase/migrations/202612020003_giro_metrics_overview.sql",
  ],
  [
    "202612020004_giro_admin_support_replies.sql",
    "../supabase/migrations/202612020004_giro_admin_support_replies.sql",
  ],
  [
    "202612020005_giro_sponsored_ads.sql",
    "../supabase/migrations/202612020005_giro_sponsored_ads.sql",
  ],
  [
    "202612020006_giro_notifications.sql",
    "../supabase/migrations/202612020006_giro_notifications.sql",
  ],
];

async function apply(transaction, name, file) {
  const applied =
    await transaction`select name from public.giro_schema_migrations where name=${name}`;
  if (applied.length) return false;

  const migration = await readFile(new URL(file, import.meta.url), "utf8");
  await transaction.unsafe(migration.replace(/^begin;\s*/i, "").replace(/commit;\s*$/i, ""));
  await transaction`insert into public.giro_schema_migrations(name) values (${name})`;
  return true;
}

const sql = postgres(connection, {
  max: 1,
  ssl: process.env.DB_SSL === "disable" ? false : "require",
});
try {
  const changes = await sql.begin(async (transaction) => {
    await transaction`select pg_advisory_xact_lock(611060001)`;
    const [state] = await transaction`
      select to_regclass('auth.users') is not null
         and to_regclass('storage.objects') is not null as supabase,
             to_regclass('public.profiles') is not null as profiles,
             to_regclass('public.channels') is not null as channels,
             to_regclass('public.posts') is not null as posts
    `;
    if (!state.supabase)
      throw new Error("A conexão precisa apontar para um banco com Supabase Auth e Storage.");

    await transaction`create table if not exists public.giro_schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
    await transaction`revoke all on public.giro_schema_migrations from public, anon, authenticated`;
    const applied = [];
    if (bootstrap) {
      const initialized =
        await transaction`select name from public.giro_schema_migrations where name=${base}`;
      if (!initialized.length && (state.profiles || state.channels || state.posts)) {
        throw new Error(
          "A opção --bootstrap exige um projeto novo. Este banco já contém tabelas do Giro+.",
        );
      }
      if (await apply(transaction, base, "../drizzle/migrations/0000_migration.sql")) {
        applied.push(base);
      }
    } else if (!state.profiles || !state.channels || !state.posts) {
      throw new Error(
        "A base do Giro+ está ausente. Use --bootstrap para preparar um projeto novo.",
      );
    }

    for (const [name, file] of migrations) {
      if (await apply(transaction, name, file)) applied.push(name);
    }
    return applied;
  });
  if (!changes.length) console.log("O esquema do Giro+ já está atualizado.");
  for (const name of changes) console.log(`Migração ${name} aplicada.`);
} finally {
  await sql.end();
}
