import "server-only";

import type { Banco } from "@/lib/db";

/**
 * Linha da view `pacientes_lista` (telefone/e-mail só para dona/recepção; a profissional
 * vê só as visitas dela). As colunas de view chegam anuláveis nos tipos gerados; aqui
 * ficam com os tipos reais.
 */
export type PacienteLista = {
  id: string;
  clinica_id: string;
  nome: string;
  telefone: string | null;
  email: string | null;
  data_nascimento: string | null;
  ativo: boolean;
  ultima_visita: string | null;
  proxima_visita: string | null;
};

/** Todas as pacientes da clínica (ativas e inativas). */
export async function listarPacientes(db: Banco, clinicaId: string): Promise<PacienteLista[]> {
  const linhas = await db
    .selectFrom("pacientes_lista")
    .select([
      "id",
      "clinica_id",
      "nome",
      "telefone",
      "email",
      "data_nascimento",
      "ativo",
      "ultima_visita",
      "proxima_visita",
    ])
    .where("clinica_id", "=", clinicaId)
    .orderBy("nome")
    .orderBy("id")
    .execute();
  return linhas as PacienteLista[];
}
