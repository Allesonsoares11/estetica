// Carrega os dados de demonstração (db/seed.sql) numa transação, com a conexão do dono
// (sem usuária: as travas tratam como rotina do sistema). Não faz nada se a Clínica Demo
// já existir — rodar de novo (ex.: a cada deploy com SEMEAR_DEMO=1) não duplica nem apaga.
//
// Uso: DATABASE_URL=postgres://... node scripts/semear.mjs
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import pg from "pg";

const CLINICA_DEMO = "11111111-1111-1111-1111-111111111111";

/** @param {pg.Client} cliente */
export async function semear(cliente) {
  const { rows } = await cliente.query("select 1 from public.clinicas where id = $1", [CLINICA_DEMO]);
  if (rows.length) {
    console.log("Seed: a Clínica Demo já existe; nada a fazer.");
    return false;
  }
  const sql = readFileSync(new URL("../db/seed.sql", import.meta.url), "utf8");
  try {
    await cliente.query("begin");
    await cliente.query(sql);
    await cliente.query("commit");
  } catch (erro) {
    await cliente.query("rollback");
    throw new Error(`Falha no seed: ${erro.message}`, { cause: erro });
  }
  console.log("Seed: dados de demonstração carregados (senha Demo@1234).");
  return true;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.DATABASE_URL) {
    console.error("Defina DATABASE_URL (veja .env.example).");
    process.exit(1);
  }
  const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
  try {
    await cliente.connect();
    await semear(cliente);
  } catch (erro) {
    console.error(erro.message);
    process.exitCode = 1;
  } finally {
    await cliente.end();
  }
}
