// APAGA e recria o banco do DATABASE_URL, aplica as migrations e carrega o seed.
// Só para desenvolvimento: recusa hosts que não sejam locais (use --forcar para outro host).
//
// Uso: npm run db:reset
import pg from "pg";
import { migrar } from "./migrar.mjs";
import { semear } from "./semear.mjs";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Defina DATABASE_URL (veja .env.example).");
  process.exit(1);
}
const alvo = new URL(url);
const banco = decodeURIComponent(alvo.pathname.slice(1));
if (!banco) {
  console.error("DATABASE_URL precisa indicar o nome do banco.");
  process.exit(1);
}
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(alvo.hostname) && !process.argv.includes("--forcar")) {
  console.error(`Recusado: ${alvo.hostname} não é local. db:reset apaga o banco inteiro.`);
  process.exit(1);
}

const manutencao = new URL(url);
manutencao.pathname = "/postgres";
const admin = new pg.Client({ connectionString: manutencao.toString() });
await admin.connect();
try {
  await admin.query(`drop database if exists "${banco.replaceAll('"', '""')}" with (force)`);
  await admin.query(`create database "${banco.replaceAll('"', '""')}"`);
  console.log(`Banco "${banco}" recriado.`);
} finally {
  await admin.end();
}

const cliente = new pg.Client({ connectionString: url });
await cliente.connect();
try {
  await migrar(cliente);
  await semear(cliente);
} catch (erro) {
  console.error(erro.message);
  process.exitCode = 1;
} finally {
  await cliente.end();
}
