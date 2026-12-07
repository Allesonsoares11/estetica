// Aplica, em ordem, as migrations de db/migrations que ainda não foram aplicadas.
// Cada arquivo roda numa transação; os aplicados ficam registrados em public._migracoes.
// Um advisory lock impede duas instâncias (ex.: dois contêineres subindo) de migrar juntas.
//
// Uso: DATABASE_URL=postgres://... node scripts/migrar.mjs   (npm run db:migrate lê o .env.local)
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";

const PASTA = fileURLToPath(new URL("../db/migrations/", import.meta.url));
const TRAVA = 4242_0001;

/** @param {pg.Client} cliente */
export async function migrar(cliente, { silencioso = false } = {}) {
  const log = silencioso ? () => {} : (msg) => console.log(msg);
  await cliente.query("select pg_advisory_lock($1)", [TRAVA]);
  try {
    await cliente.query(`
      create table if not exists public._migracoes (
        nome text primary key,
        aplicada_em timestamptz not null default now()
      )`);
    const { rows } = await cliente.query("select nome from public._migracoes");
    const aplicadas = new Set(rows.map((r) => r.nome));
    const arquivos = readdirSync(PASTA)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    let novas = 0;
    for (const arquivo of arquivos) {
      if (aplicadas.has(arquivo)) continue;
      const sql = readFileSync(PASTA + arquivo, "utf8");
      try {
        await cliente.query("begin");
        await cliente.query(sql);
        await cliente.query("insert into public._migracoes (nome) values ($1)", [arquivo]);
        await cliente.query("commit");
      } catch (erro) {
        await cliente.query("rollback");
        throw new Error(`Falha na migration ${arquivo}: ${erro.message}`, { cause: erro });
      }
      log(`aplicada: ${arquivo}`);
      novas++;
    }
    log(novas ? `${novas} migration(s) aplicada(s).` : "Banco em dia: nenhuma migration nova.");
  } finally {
    await cliente.query("select pg_advisory_unlock($1)", [TRAVA]);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.DATABASE_URL) {
    console.error("Defina DATABASE_URL (veja .env.example).");
    process.exit(1);
  }
  const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
  try {
    await cliente.connect();
    await migrar(cliente);
  } catch (erro) {
    console.error(erro.message);
    process.exitCode = 1;
  } finally {
    await cliente.end();
  }
}
