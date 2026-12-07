// Roda os testes pgTAP (db/tests/*.test.sql) contra o banco do DATABASE_URL e confere o TAP.
// Cada arquivo abre a própria transação e termina em rollback (não suja o banco).
// Precisa da extensão pgTAP instalada no servidor (a imagem de db/Dockerfile já tem).
//
// Uso: npm run test:db  [-- nome-do-arquivo.test.sql]
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

const PASTA = fileURLToPath(new URL("../db/tests/", import.meta.url));
if (!process.env.DATABASE_URL) {
  console.error("Defina DATABASE_URL (veja .env.example).");
  process.exit(1);
}

const filtro = process.argv.slice(2);
const arquivos = readdirSync(PASTA)
  .filter((f) => f.endsWith(".test.sql") && (!filtro.length || filtro.includes(f)))
  .sort();

let totalOk = 0;
let totalFalhas = 0;
let arquivosComFalha = 0;

for (const arquivo of arquivos) {
  const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await cliente.connect();
  const linhas = [];
  let erro = null;
  try {
    const resultado = await cliente.query(readFileSync(PASTA + arquivo, "utf8"));
    for (const r of [resultado].flat()) {
      if (r.fields?.length !== 1) continue;
      for (const row of r.rows) {
        const valor = row[r.fields[0].name];
        if (typeof valor === "string") linhas.push(...valor.split("\n"));
      }
    }
  } catch (e) {
    erro = e;
  } finally {
    await cliente.end().catch(() => {});
  }

  const plano = Number(linhas.find((l) => /^1\.\.\d+$/.test(l))?.slice(3) ?? NaN);
  const ok = linhas.filter((l) => /^ok \d+/.test(l)).length;
  const falhas = linhas.filter((l) => /^not ok \d+/.test(l));
  const problemas = [];
  if (erro) problemas.push(`erro de SQL: ${erro.message}`);
  if (falhas.length) problemas.push(`${falhas.length} teste(s) falharam`);
  if (!erro && ok + falhas.length !== plano) problemas.push(`plano de ${plano} testes, rodaram ${ok + falhas.length}`);

  totalOk += ok;
  totalFalhas += falhas.length + (problemas.length && !falhas.length ? 1 : 0);
  if (problemas.length) {
    arquivosComFalha++;
    console.log(`FALHA ${arquivo}: ${problemas.join("; ")}`);
    // mostra os testes que falharam com os diagnósticos ("# ...") logo abaixo de cada um
    let mostrar = false;
    for (const l of linhas) {
      if (/^(not )?ok \d+/.test(l)) mostrar = l.startsWith("not ok");
      if (mostrar || (l.startsWith("#") && /Looks like/.test(l))) console.log(`    ${l}`);
    }
  } else {
    console.log(`ok    ${arquivo} (${ok} testes)`);
  }
}

console.log(
  `\nTestes do banco: ${totalOk} ok, ${totalFalhas} falha(s) em ${arquivos.length} arquivo(s)` +
    (arquivosComFalha ? ` — ${arquivosComFalha} arquivo(s) com problema` : ""),
);
process.exit(arquivosComFalha ? 1 : 0);
