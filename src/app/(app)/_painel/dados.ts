import "server-only";

import type { ContextoCompleto } from "@/lib/contexto";
import { intervaloDoDiaSP } from "@/lib/datas";
import type { Banco } from "@/lib/db";
import type { StatusAtendimento } from "@/lib/rotulos";

export type AtendimentoDoDia = {
  id: string;
  inicio: string;
  fim: string;
  status: StatusAtendimento;
  paciente: { nome: string } | null;
  procedimento: { nome: string } | null;
  profissional: { id: string; nome: string } | null;
};

/** Agenda do dia (sem valores). Profissional vê só os próprios atendimentos. */
export async function carregarAgendaDoDia(db: Banco, ctx: ContextoCompleto, hoje: string): Promise<AtendimentoDoDia[]> {
  const { inicio, fim } = intervaloDoDiaSP(hoje);
  // View agenda_itens: profissional só enxerga os próprios atendimentos (e sem valores).
  let q = db
    .selectFrom("agenda_itens")
    .select([
      "id",
      "inicio",
      "fim",
      "status",
      "paciente_nome",
      "procedimento_nome",
      "profissional_id",
      "profissional_nome",
    ])
    .where("clinica_id", "=", ctx.clinica.id)
    .where("inicio", ">=", inicio.toISOString())
    .where("inicio", "<", fim.toISOString())
    .where("status", "<>", "cancelado");
  if (ctx.papel === "profissional") q = q.where("profissional_id", "=", ctx.membro.id);
  const linhas = await q.orderBy("inicio").execute();
  // Colunas de view chegam como anuláveis nos tipos gerados; os joins da view garantem os valores.
  return linhas.map((a) => ({
    id: a.id!,
    inicio: a.inicio!,
    fim: a.fim!,
    status: a.status!,
    paciente: { nome: a.paciente_nome! },
    procedimento: { nome: a.procedimento_nome! },
    profissional: { id: a.profissional_id!, nome: a.profissional_nome! },
  }));
}

/** Lembretes pendentes para hoje e atrasados. */
export async function contarLembretes(
  db: Banco,
  clinicaId: string,
  hoje: string,
): Promise<{ hoje: number; atrasados: number }> {
  return db
    .selectFrom("lembretes")
    .select((eb) => [
      eb.fn.countAll<number>().filterWhere("data_prevista", "=", hoje).as("hoje"),
      eb.fn.countAll<number>().filterWhere("data_prevista", "<", hoje).as("atrasados"),
    ])
    .where("clinica_id", "=", clinicaId)
    .where("status", "=", "pendente")
    .executeTakeFirstOrThrow();
}

/** Instante da requisição (a página é dinâmica: calculada a cada acesso). */
export function momentoAtual(): number {
  return Date.now();
}

export type PassoInicial = { chave: string; titulo: string; descricao: string; href: string; feito: boolean };

/** Checklist "Primeiros passos" da clínica nova (some quando tudo estiver feito). */
export async function carregarPrimeirosPassos(db: Banco, clinicaId: string): Promise<PassoInicial[] | null> {
  const contar = async (tabela: "procedimentos" | "taxas_forma_pagamento" | "pacientes" | "membros") =>
    (
      await db
        .selectFrom(tabela)
        .select((eb) => eb.fn.countAll<number>().as("n"))
        .where("clinica_id", "=", clinicaId)
        .executeTakeFirstOrThrow()
    ).n;
  const [proc, taxas, pacientes, equipe, clinica] = await Promise.all([
    contar("procedimentos"),
    contar("taxas_forma_pagamento"),
    contar("pacientes"),
    contar("membros"),
    db.selectFrom("clinicas").select("horario_funcionamento").where("id", "=", clinicaId).executeTakeFirst(),
  ]);
  const passos: PassoInicial[] = [
    {
      chave: "procedimentos",
      titulo: "Cadastre seus procedimentos",
      descricao: "Com o preço que a sua clínica cobra, a duração e os insumos usados.",
      href: "/procedimentos/novo",
      feito: proc > 0,
    },
    {
      chave: "taxas",
      titulo: "Informe as taxas da maquininha",
      descricao: "Para o lucro descontar o que fica com o cartão.",
      href: "/configuracoes/taxas",
      feito: taxas > 0,
    },
    {
      chave: "horario",
      titulo: "Defina o horário de funcionamento",
      descricao: "Para avisar agendamentos fora do expediente e estimar os custos fixos.",
      href: "/configuracoes/clinica",
      feito: Boolean(clinica?.horario_funcionamento),
    },
    {
      chave: "equipe",
      titulo: "Adicione a sua equipe",
      descricao: "Profissionais e recepção, com a comissão de cada uma.",
      href: "/configuracoes/equipe",
      feito: equipe > 1,
    },
    {
      chave: "pacientes",
      titulo: "Importe suas pacientes",
      descricao: "De uma planilha (CSV) ou cadastrando uma a uma.",
      href: "/pacientes/importar",
      feito: pacientes > 0,
    },
  ];
  return passos.every((p) => p.feito) ? null : passos;
}
