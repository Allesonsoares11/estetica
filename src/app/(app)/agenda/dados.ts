import "server-only";

import type { ItemAgenda, OpcaoProcedimento, OpcaoProfissional } from "@/components/agenda/tipos";
import type { ContextoCompleto } from "@/lib/contexto";
import type { Banco } from "@/lib/db";
import { lerHorario, type HorarioFuncionamento } from "@/lib/financeiro/capacidade";
import type { StatusAtendimento } from "@/lib/rotulos";

/**
 * Colunas das listas da agenda, lidas da view `agenda_itens` (db/migrations/*_fundacao_seguranca):
 * a profissional só enxerga os próprios atendimentos e nunca o valor; dona/recepção veem tudo.
 */
export const SELECT_ITEM_AGENDA = [
  "id",
  "inicio",
  "fim",
  "status",
  "paciente_id",
  "paciente_nome",
  "procedimento_nome",
  "profissional_id",
  "profissional_nome",
  "profissional_cor",
] as const;

export type LinhaAgenda = {
  id: string;
  inicio: string;
  fim: string;
  status: StatusAtendimento;
  paciente_id: string;
  paciente_nome: string;
  procedimento_nome: string;
  profissional_id: string;
  profissional_nome: string;
  profissional_cor: string | null;
};

export function paraItemAgenda(l: LinhaAgenda): ItemAgenda {
  return {
    id: l.id,
    inicio: l.inicio,
    fim: l.fim,
    status: l.status,
    paciente: l.paciente_nome ?? "Paciente",
    procedimento: l.procedimento_nome ?? "Procedimento",
    profissional: l.profissional_nome ?? "—",
    cor: l.profissional_cor ?? null,
  };
}

/**
 * Quem pode atender: membros ativos, exceto a recepção (dona e profissionais,
 * inclusive profissionais sem login).
 */
export async function carregarProfissionais(db: Banco, ctx: ContextoCompleto): Promise<OpcaoProfissional[]> {
  return db
    .selectFrom("membros")
    .select(["id", "nome", "cor"])
    .where("clinica_id", "=", ctx.clinica.id)
    .where("ativo", "=", true)
    .where("papel", "<>", "recepcao")
    .orderBy("nome")
    .execute();
}

export async function carregarProcedimentos(db: Banco, ctx: ContextoCompleto): Promise<OpcaoProcedimento[]> {
  return db
    .selectFrom("procedimentos")
    .select(["id", "nome", "preco_centavos", "duracao_min"])
    .where("clinica_id", "=", ctx.clinica.id)
    .where("ativo", "=", true)
    .orderBy("nome")
    .execute();
}

/** Horário de funcionamento (para avisar agendamento fora do expediente). */
export async function carregarHorario(db: Banco, ctx: ContextoCompleto): Promise<HorarioFuncionamento | null> {
  const data = await db
    .selectFrom("clinicas")
    .select("horario_funcionamento")
    .where("id", "=", ctx.clinica.id)
    .executeTakeFirst();
  return lerHorario(data?.horario_funcionamento ?? null);
}
