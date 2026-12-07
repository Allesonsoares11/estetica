import { sql } from "kysely";
import { dbSistema } from "@/lib/db";

/**
 * Health check para o Docker/proxy reverso: 200 se o app responde e o banco aceita consultas,
 * 503 caso contrário. Público (sem login) e sem dados sensíveis.
 */
export async function GET() {
  const cabecalhos = { "Cache-Control": "no-store" };
  try {
    await sql`select 1`.execute(dbSistema);
    return Response.json({ ok: true, banco: "ok" }, { headers: cabecalhos });
  } catch (e) {
    console.error("[health] banco indisponível:", e instanceof Error ? e.message : e);
    return Response.json({ ok: false, banco: "indisponível" }, { status: 503, headers: cabecalhos });
  }
}
