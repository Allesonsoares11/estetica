import "server-only";

import type { Selectable } from "kysely";
import { jsonArrayFrom, jsonObjectFrom } from "kysely/helpers/postgres";
import { comUsuario, type Banco } from "@/lib/db";
import type { Despesas, TipoRecebimento } from "@/lib/db/tipos";
import type { FormaPagamento, StatusAtendimento } from "@/lib/rotulos";
import { capacidadeDoMes, lerHorario, type HorarioFuncionamento } from "./capacidade";
import {
  calcularAReceber,
  resumirComissoes,
  calcularCaixa,
  calcularCompetencia,
  mesDoInstante,
  montarSerieMensal,
  type AReceber,
  type AtendimentoFinanceiro,
  type RecebimentoCaixa,
  type SaidaCaixaValor,
} from "./lucro";
import { limitesDoMes, ultimosMeses, type Mes } from "./meses";

/**
 * Carregamento dos dados financeiros (sempre como a usuária logada, via comUsuario: tudo
 * passa pela RLS, e custos_atendimento/despesas só retornam linhas para a dona).
 * Os helpers recebem a conexão (`db`) da transação aberta pela página.
 */

export type Despesa = Selectable<Despesas>;

export async function aliquotaImposto(db: Banco, clinicaId: string): Promise<number> {
  const c = await db
    .selectFrom("clinicas")
    .select("aliquota_imposto_bp")
    .where("id", "=", clinicaId)
    .executeTakeFirstOrThrow();
  return c.aliquota_imposto_bp;
}

type LinhaAtendimento = {
  id: string;
  inicio: string;
  fim: string;
  status: StatusAtendimento;
  valor_fechado_centavos: number;
  procedimento: { id: string; nome: string } | null;
  profissional: { id: string; nome: string } | null;
  paciente: { id: string; nome: string } | null;
  custos_atendimento: Array<{
    id: string;
    tipo: AtendimentoFinanceiro["custos"][number]["tipo"];
    descricao: string | null;
    valor_centavos: number;
  }>;
  recebimentos: Array<{
    id: string;
    tipo: TipoRecebimento;
    forma: FormaPagamento;
    parcelas: number;
    valor_centavos: number;
    taxa_valor_centavos: number;
    recebido_em: string;
  }>;
};

export type AtendimentoDetalhado = AtendimentoFinanceiro & { status: StatusAtendimento; linha: LinhaAtendimento };

/** Atendimentos com procedimento, profissional, paciente, custos e recebimentos (nulos/vazios se a RLS esconder). */
function selecionarAtendimentos(db: Banco, clinicaId: string) {
  return db
    .selectFrom("atendimentos as a")
    .select((eb) => [
      "a.id",
      "a.inicio",
      "a.fim",
      "a.status",
      "a.valor_fechado_centavos",
      jsonObjectFrom(
        eb.selectFrom("procedimentos as pr").select(["pr.id", "pr.nome"]).whereRef("pr.id", "=", "a.procedimento_id"),
      ).as("procedimento"),
      jsonObjectFrom(
        eb.selectFrom("membros as m").select(["m.id", "m.nome"]).whereRef("m.id", "=", "a.profissional_id"),
      ).as("profissional"),
      jsonObjectFrom(
        eb.selectFrom("pacientes as p").select(["p.id", "p.nome"]).whereRef("p.id", "=", "a.paciente_id"),
      ).as("paciente"),
      jsonArrayFrom(
        eb
          .selectFrom("custos_atendimento as c")
          .select(["c.id", "c.tipo", "c.descricao", "c.valor_centavos"])
          .whereRef("c.atendimento_id", "=", "a.id")
          .orderBy("c.created_at")
          .orderBy("c.id"),
      ).as("custos_atendimento"),
      jsonArrayFrom(
        eb
          .selectFrom("recebimentos as r")
          .select([
            "r.id",
            "r.tipo",
            "r.forma",
            "r.parcelas",
            "r.valor_centavos",
            "r.taxa_valor_centavos",
            "r.recebido_em",
          ])
          .whereRef("r.atendimento_id", "=", "a.id")
          .orderBy("r.recebido_em")
          .orderBy("r.id"),
      ).as("recebimentos"),
    ])
    .where("a.clinica_id", "=", clinicaId);
}

function normalizar(l: LinhaAtendimento): AtendimentoDetalhado {
  return {
    id: l.id,
    inicio: l.inicio,
    fim: l.fim,
    status: l.status,
    valor_fechado_centavos: l.valor_fechado_centavos,
    procedimento: l.procedimento,
    profissional: l.profissional,
    paciente: l.paciente,
    custos: l.custos_atendimento.map((c) => ({ tipo: c.tipo, valor_centavos: c.valor_centavos })),
    recebimentos: l.recebimentos.map((r) => ({
      valor_centavos: r.valor_centavos,
      taxa_valor_centavos: r.taxa_valor_centavos,
      recebido_em: r.recebido_em,
    })),
    linha: l,
  };
}

/** Atendimentos REALIZADOS com início em [inicio, fim) (ISO), com custos e recebimentos. */
export async function carregarRealizados(
  db: Banco,
  clinicaId: string,
  inicio: string,
  fim: string,
): Promise<AtendimentoDetalhado[]> {
  const linhas = await selecionarAtendimentos(db, clinicaId)
    .where("a.status", "=", "realizado")
    .where("a.inicio", ">=", inicio)
    .where("a.inicio", "<", fim)
    .orderBy("a.inicio")
    .orderBy("a.id")
    .execute();
  return linhas.map(normalizar);
}

/** Um atendimento (qualquer status) com custos e recebimentos. */
export async function carregarAtendimento(
  db: Banco,
  clinicaId: string,
  id: string,
): Promise<AtendimentoDetalhado | null> {
  const linha = await selecionarAtendimentos(db, clinicaId).where("a.id", "=", id).executeTakeFirst();
  return linha ? normalizar(linha) : null;
}

/** Despesas com competência em [mesInicial, mesFinal] (inclusive). */
export async function carregarDespesasCompetencia(
  db: Banco,
  clinicaId: string,
  mesInicial: Mes,
  mesFinal: Mes,
): Promise<Despesa[]> {
  return db
    .selectFrom("despesas")
    .selectAll()
    .where("clinica_id", "=", clinicaId)
    .where("competencia", ">=", `${mesInicial}-01`)
    .where("competencia", "<", limitesDoMes(mesFinal).proximoPrimeiroDia)
    .orderBy("competencia")
    .orderBy("vencimento", (ob) => ob.asc().nullsLast())
    .orderBy("id")
    .execute();
}

/** Despesas pagas (pago_em) em [de, ateExclusivo). */
export async function carregarDespesasPagas(
  db: Banco,
  clinicaId: string,
  de: string,
  ateExclusivo: string,
): Promise<Array<{ valor_centavos: number; pago_em: string }>> {
  const linhas = await db
    .selectFrom("despesas")
    .select(["id", "valor_centavos", "pago_em"])
    .where("clinica_id", "=", clinicaId)
    .where("pago_em", ">=", de)
    .where("pago_em", "<", ateExclusivo)
    .orderBy("id")
    .execute();
  return linhas.map((l) => ({ valor_centavos: l.valor_centavos, pago_em: l.pago_em! }));
}

export type RecebimentoListado = RecebimentoCaixa & {
  id: string;
  tipo: TipoRecebimento;
  parcelas: number;
  recebido_em: string;
  observacoes: string | null;
  paciente: string | null;
  atendimento_id: string | null;
  procedimento: string | null;
};

/** Recebimentos com recebido_em em [de, ateExclusivo), opcionalmente de uma forma. */
export async function carregarRecebimentos(
  db: Banco,
  clinicaId: string,
  de: string,
  ateExclusivo: string,
  forma?: FormaPagamento,
): Promise<RecebimentoListado[]> {
  // left joins: paciente/atendimento/procedimento que a RLS esconder vêm nulos
  let q = db
    .selectFrom("recebimentos as r")
    .leftJoin("pacientes as p", "p.id", "r.paciente_id")
    .leftJoin("atendimentos as a", "a.id", "r.atendimento_id")
    .leftJoin("procedimentos as pr", "pr.id", "a.procedimento_id")
    .select([
      "r.id",
      "r.tipo",
      "r.forma",
      "r.parcelas",
      "r.valor_centavos",
      "r.taxa_valor_centavos",
      "r.recebido_em",
      "r.observacoes",
      "r.atendimento_id",
      "p.nome as paciente_nome",
      "a.status as status_atendimento",
      "pr.nome as procedimento_nome",
    ])
    .where("r.clinica_id", "=", clinicaId)
    .where("r.recebido_em", ">=", de)
    .where("r.recebido_em", "<", ateExclusivo);
  if (forma) q = q.where("r.forma", "=", forma);
  const linhas = await q.orderBy("r.recebido_em", "desc").orderBy("r.id").execute();
  return linhas.map((l) => ({
    id: l.id,
    tipo: l.tipo,
    forma: l.forma,
    parcelas: l.parcelas,
    valor_centavos: l.valor_centavos,
    taxa_valor_centavos: l.taxa_valor_centavos,
    recebido_em: l.recebido_em,
    observacoes: l.observacoes,
    atendimento_id: l.atendimento_id,
    paciente: l.paciente_nome ?? null,
    procedimento: l.procedimento_nome ?? null,
    status_atendimento: l.status_atendimento ?? null,
  }));
}

/**
 * "Ainda vão te pagar" — conceito ÚNICO (Início e Financeiro usam esta função):
 * total = tudo que falta receber de atendimentos realizados (qualquer mês);
 * doMes = a parte que é de atendimentos realizados no mês informado.
 */
export async function carregarAReceber(db: Banco, clinicaId: string, mes: Mes): Promise<AReceber> {
  const linhas = await db
    .selectFrom("atendimentos as a")
    .select((eb) => [
      "a.id",
      "a.inicio",
      "a.valor_fechado_centavos",
      jsonArrayFrom(
        eb.selectFrom("recebimentos as r").select("r.valor_centavos").whereRef("r.atendimento_id", "=", "a.id"),
      ).as("recebimentos"),
    ])
    .where("a.clinica_id", "=", clinicaId)
    .where("a.status", "=", "realizado")
    .orderBy("a.id")
    .execute();
  return calcularAReceber(
    linhas.map((l) => ({
      inicio: l.inicio,
      valor_fechado_centavos: l.valor_fechado_centavos,
      recebido_centavos: l.recebimentos.reduce((s, r) => s + r.valor_centavos, 0),
    })),
    mes,
  );
}

/** Horário de funcionamento da clínica e quantas profissionais atendem (dona + profissionais ativas). */
export async function carregarHorarioEEquipe(
  db: Banco,
  clinicaId: string,
): Promise<{ horario: HorarioFuncionamento | null; profissionais: number }> {
  const [clinica, equipe] = await Promise.all([
    db.selectFrom("clinicas").select("horario_funcionamento").where("id", "=", clinicaId).executeTakeFirstOrThrow(),
    db
      .selectFrom("membros")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where("clinica_id", "=", clinicaId)
      .where("ativo", "=", true)
      .where("papel", "<>", "recepcao")
      .executeTakeFirstOrThrow(),
  ]);
  return { horario: lerHorario(clinica.horario_funcionamento), profissionais: equipe.n };
}

/**
 * Tudo que o /financeiro precisa para um mês: competência e caixa do mês, a série dos
 * últimos `nMeses` meses e os atendimentos do mês (para lista e rankings).
 */
export async function carregarFinanceiroDoMes(usuarioId: string, clinicaId: string, mes: Mes, nMeses = 6) {
  const meses = ultimosMeses(mes, nMeses);
  const primeiro = limitesDoMes(meses[0]);
  const ultimo = limitesDoMes(mes);

  const [aliquota, atendimentos, despesas, recebimentos, despesasPagas, saidas, equipe, aReceber] = await comUsuario(
    usuarioId,
    (db) =>
      Promise.all([
        aliquotaImposto(db, clinicaId),
        carregarRealizados(db, clinicaId, primeiro.inicio, ultimo.fim),
        carregarDespesasCompetencia(db, clinicaId, meses[0], mes),
        carregarRecebimentos(db, clinicaId, primeiro.primeiroDia, ultimo.proximoPrimeiroDia),
        carregarDespesasPagas(db, clinicaId, primeiro.primeiroDia, ultimo.proximoPrimeiroDia),
        carregarSaidasCaixa(db, clinicaId, primeiro.primeiroDia, ultimo.proximoPrimeiroDia),
        carregarHorarioEEquipe(db, clinicaId),
        carregarAReceber(db, clinicaId, mes),
      ]),
  );

  const atendimentosDoMes = atendimentos.filter((a) => mesDoInstante(a.inicio) === mes);
  const despesasDoMes = despesas.filter((d) => d.competencia.slice(0, 7) === mes);
  const competencia = calcularCompetencia({
    atendimentos: atendimentosDoMes,
    despesas: despesasDoMes,
    capacidadeMinutos: capacidadeDoMes(mes, equipe.horario, equipe.profissionais),
  });
  const caixa = calcularCaixa({
    recebimentos: recebimentos.filter((r) => r.recebido_em.slice(0, 7) === mes),
    despesasPagas: despesasPagas.filter((d) => d.pago_em.slice(0, 7) === mes),
    saidasCaixa: saidas.filter((d) => d.data_pagamento.slice(0, 7) === mes),
  });
  const serie = montarSerieMensal({ meses, atendimentos, despesas, recebimentos, despesasPagas, saidasCaixa: saidas });

  return {
    aliquota,
    competencia,
    caixa,
    serie,
    atendimentosDoMes,
    despesasDoMes,
    aReceber,
    temHorario: !!equipe.horario,
  };
}

/** Números do painel inicial (mês atual + "ainda vão te pagar"). */
export async function carregarNumerosPainel(db: Banco, clinicaId: string, mes: Mes) {
  const l = limitesDoMes(mes);
  const [atendimentos, despesas, recebimentos, despesasPagas, saidas, aReceber] = await Promise.all([
    carregarRealizados(db, clinicaId, l.inicio, l.fim),
    carregarDespesasCompetencia(db, clinicaId, mes, mes),
    carregarRecebimentos(db, clinicaId, l.primeiroDia, l.proximoPrimeiroDia),
    carregarDespesasPagas(db, clinicaId, l.primeiroDia, l.proximoPrimeiroDia),
    carregarSaidasCaixa(db, clinicaId, l.primeiroDia, l.proximoPrimeiroDia),
    carregarAReceber(db, clinicaId, mes),
  ]);
  return {
    competencia: calcularCompetencia({ atendimentos, despesas }),
    caixa: calcularCaixa({ recebimentos, despesasPagas, saidasCaixa: saidas }),
    aReceber,
  };
}

/** Contexto do mês de um atendimento, para a estimativa de custos fixos dele. */
export async function carregarMesDoAtendimento(db: Banco, clinicaId: string, mes: Mes) {
  const l = limitesDoMes(mes);
  const [aliquota, atendimentos, despesas, equipe] = await Promise.all([
    aliquotaImposto(db, clinicaId),
    carregarRealizados(db, clinicaId, l.inicio, l.fim),
    carregarDespesasCompetencia(db, clinicaId, mes, mes),
    carregarHorarioEEquipe(db, clinicaId),
  ]);
  return {
    aliquota,
    atendimentos,
    despesas,
    capacidadeMinutos: capacidadeDoMes(mes, equipe.horario, equipe.profissionais),
  };
}

/**
 * Saídas de caixa que não são custo do mês (Plano A: compras de insumo, pagamento de
 * comissões) com data_pagamento em [de, ateExclusivo).
 */
export async function carregarSaidasCaixa(
  db: Banco,
  clinicaId: string,
  de: string,
  ateExclusivo: string,
): Promise<Array<SaidaCaixaValor & { data_pagamento: string }>> {
  const linhas = await db
    .selectFrom("saidas_caixa")
    .select(["id", "tipo", "valor_centavos", "data_pagamento"])
    .where("clinica_id", "=", clinicaId)
    .where("data_pagamento", ">=", de)
    .where("data_pagamento", "<", ateExclusivo)
    .orderBy("id")
    .execute();
  return linhas.map((l) => ({ tipo: l.tipo, valor_centavos: l.valor_centavos, data_pagamento: l.data_pagamento }));
}

export type SaidaListada = {
  id: string;
  tipo: SaidaCaixaValor["tipo"];
  descricao: string;
  valor_centavos: number;
  data_pagamento: string;
  quantidade: number | null;
  membro: string | null;
  insumo: string | null;
};

/** Compras e pagamentos de comissão do mês, com nomes (tela Compras e comissões). */
export async function carregarComprasEComissoes(usuarioId: string, clinicaId: string, mes: Mes) {
  const l = limitesDoMes(mes);
  const [saidas, custos, membros, insumos] = await comUsuario(usuarioId, (db) =>
    Promise.all([
      db
        .selectFrom("saidas_caixa as s")
        .leftJoin("membros as m", "m.id", "s.membro_id")
        .leftJoin("insumos as i", "i.id", "s.insumo_id")
        .select([
          "s.id",
          "s.tipo",
          "s.descricao",
          "s.valor_centavos",
          "s.data_pagamento",
          "s.quantidade",
          "s.membro_id",
          "m.nome as membro_nome",
          "i.nome as insumo_nome",
        ])
        .where("s.clinica_id", "=", clinicaId)
        .where("s.data_pagamento", ">=", l.primeiroDia)
        .where("s.data_pagamento", "<", l.proximoPrimeiroDia)
        .orderBy("s.data_pagamento", "desc")
        .orderBy("s.id")
        .execute(),
      // Comissão GERADA no mês: custos "comissao" dos atendimentos realizados no mês
      db
        .selectFrom("custos_atendimento as c")
        .innerJoin("atendimentos as a", "a.id", "c.atendimento_id")
        .leftJoin("membros as m", "m.id", "a.profissional_id")
        .select(["c.valor_centavos", "a.profissional_id", "m.nome as profissional_nome"])
        .where("c.clinica_id", "=", clinicaId)
        .where("c.tipo", "=", "comissao")
        .where("a.status", "=", "realizado")
        .where("a.inicio", ">=", l.inicio)
        .where("a.inicio", "<", l.fim)
        .orderBy("c.id")
        .execute(),
      db
        .selectFrom("membros")
        .select(["id", "nome"])
        .where("clinica_id", "=", clinicaId)
        .where("ativo", "=", true)
        .where("papel", "<>", "recepcao")
        .orderBy("nome")
        .execute(),
      db
        .selectFrom("insumos")
        .select(["id", "nome", "unidade"])
        .where("clinica_id", "=", clinicaId)
        .where("ativo", "=", true)
        .orderBy("nome")
        .execute(),
    ]),
  );

  const lista: SaidaListada[] = saidas.map((x) => ({
    id: x.id,
    tipo: x.tipo,
    descricao: x.descricao,
    valor_centavos: x.valor_centavos,
    data_pagamento: x.data_pagamento,
    quantidade: x.quantidade === null ? null : Number(x.quantidade),
    membro: x.membro_nome ?? null,
    insumo: x.insumo_nome ?? null,
  }));
  const comissoes = resumirComissoes(
    custos.map((c) => ({
      membroId: c.profissional_id,
      nome: c.profissional_nome ?? "Profissional",
      valor_centavos: c.valor_centavos,
    })),
    saidas
      .filter((x) => x.tipo === "pagamento_comissao" && x.membro_id)
      .map((x) => ({
        membroId: x.membro_id!,
        nome: x.membro_nome ?? "Profissional",
        valor_centavos: x.valor_centavos,
      })),
  );
  return {
    compras: lista.filter((x) => x.tipo !== "pagamento_comissao"),
    pagamentosComissao: lista.filter((x) => x.tipo === "pagamento_comissao"),
    comissoes,
    profissionais: membros,
    insumos,
  };
}
