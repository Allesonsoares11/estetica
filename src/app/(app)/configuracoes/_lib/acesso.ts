import "server-only";

import type { ResultadoAcao } from "@/lib/acoes";
import { exigirPapel, SemPermissaoError, type ContextoCompleto } from "@/lib/contexto";
import { parsePercentual } from "@/lib/money";

/** Para server actions de configuração: só a dona altera. Retorna o contexto ou um erro amigável. */
export async function exigirDona(): Promise<
  { ctx: ContextoCompleto; erro?: never } | { ctx?: never; erro: ResultadoAcao }
> {
  try {
    return { ctx: await exigirPapel(["dona"]) };
  } catch (e) {
    if (e instanceof SemPermissaoError) {
      return { erro: { ok: false, erro: "Somente a dona da clínica pode alterar as configurações." } };
    }
    throw e;
  }
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lê um percentual digitado ("4,99", "30%") entre 0% e 100%: bp, null se vazio, ou "invalido". */
export function lerPercentual(valor: FormDataEntryValue | null): number | null | "invalido" {
  const texto = String(valor ?? "").trim();
  if (!texto) return null;
  const bp = parsePercentual(texto);
  if (bp === null || bp < 0 || bp > 10000) return "invalido";
  return bp;
}
