// Ponto de entrada do contêiner de produção (Dockerfile):
//   1. aplica as migrations pendentes (scripts/migrar.mjs);
//   2. se SEMEAR_DEMO=1, carrega os dados de demonstração (só se a Clínica Demo ainda não existir);
//   3. sobe o servidor do Next (server.js do build standalone).
// Se a migração falhar, o contêiner sai com erro (não sobe app com banco desatualizado).
import pg from "pg";
import { migrar } from "./migrar.mjs";
import { semear } from "./semear.mjs";

if (!process.env.DATABASE_URL) {
  console.error("Defina DATABASE_URL.");
  process.exit(1);
}

const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await cliente.connect();
  await migrar(cliente);
  if (process.env.SEMEAR_DEMO === "1") await semear(cliente);
} catch (erro) {
  console.error(erro.message);
  process.exit(1);
} finally {
  await cliente.end().catch(() => {});
}

await import("../server.js");
