/**
 * Cálculos financeiros PUROS (sem banco). Definições completas em ./README.md.
 * Tudo em centavos inteiros; arredondamento half-up (ver ./arredondamento.ts).
 */
import { dataSP } from "@/lib/datas";
import type { FormaPagamento, StatusAtendimento, TipoCustoAtendimento } from "@/lib/rotulos";
import { dividirHalfUp } from "./arredondamento";
import type { Mes } from "./meses";

// ---------------------------------------------------------------------------
// Tipos de entrada (formato vindo do banco, já normalizado)
// ---------------------------------------------------------------------------

export type CustoDoAtendimento = { tipo: TipoCustoAtendimento; valor_centavos: number };
export type RecebimentoDoAtendimento = { valor_centavos: number; taxa_valor_centavos: number; recebido_em: string };
export type Ref = { id: string; nome: string };

export type AtendimentoFinanceiro = {
  id: string;
  /** timestamptz ISO */
  inicio: string;
  /** timestamptz ISO */
  fim: string;
  valor_fechado_centavos: number;
  procedimento: Ref | null;
  profissional: Ref | null;
  paciente: Ref | null;
  custos: CustoDoAtendimento[];
  recebimentos: RecebimentoDoAtendimento[];
};

export type DespesaValor = { valor_centavos: number; pago_em?: string | null };

/** Saídas de caixa que NÃO mexem no lucro (Plano A): compras de insumo, pagamento de comissões. */
export type TipoSaidaCaixa = "compra_insumo" | "pagamento_comissao" | "outro_nao_lucro";
export type SaidaCaixaValor = { tipo: TipoSaidaCaixa; valor_centavos: number };

export type RecebimentoCaixa = {
  valor_centavos: number;
  taxa_valor_centavos: number;
  forma: FormaPagamento;
  /** Status do atendimento ligado (null = recebimento avulso). */
  status_atendimento: StatusAtendimento | null;
};

// ---------------------------------------------------------------------------
// Lucro por atendimento
// ---------------------------------------------------------------------------

export type LucroAtendimento = {
  id: string;
  minutos: number;
  /** valor_fechado */
  receita: number;
  /** soma bruta dos recebimentos ligados (qualquer data) */
  recebido: number;
  /** max(0, receita - recebido) */
  aReceber: number;
  insumos: number;
  comissao: number;
  /** taxas descontadas nos recebimentos ligados */
  taxasRecebimentos: number;
  /** custos manuais do tipo "taxa" */
  taxasManuais: number;
  /** taxasRecebimentos + taxasManuais */
  taxas: number;
  /** custos manuais do tipo "outro" */
  outros: number;
  /** custo "imposto" GRAVADO no atendimento (alíquota congelada no dia em que virou realizado) */
  imposto: number;
  /** insumos + comissao + taxas + outros + imposto */
  custosDiretos: number;
  /** LUCRO DO ATENDIMENTO (antes dos custos fixos) = receita - custosDiretos */
  lucro: number;
  /** lucro / receita em bp (null se receita 0) */
  margemBp: number | null;
  /**
   * Parte ESTIMADA dos custos fixos (informação secundária): custos fixos do mês ÷ capacidade
   * do mês em minutos × minutos do atendimento. null sem horário de funcionamento configurado.
   */
  rateioEstimado: number | null;
  /** true se ainda falta receber: a taxa do que falta ainda não é conhecida. */
  taxaParcial: boolean;
};

/** Duração em minutos (fim - inicio), arredondada; nunca negativa. */
export function duracaoMinutos(inicio: string, fim: string): number {
  const ms = new Date(fim).getTime() - new Date(inicio).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.round(ms / 60000);
}

function somaTipo(custos: CustoDoAtendimento[], tipo: TipoCustoAtendimento) {
  return custos.filter((c) => c.tipo === tipo).reduce((s, c) => s + c.valor_centavos, 0);
}

/** Margem em bp, half-up. Usa BigInt quando lucro × 10000 passaria do inteiro seguro do JS. */
export function margemBp(lucro: number, receita: number): number | null {
  if (receita <= 0) return null;
  if (Number.isSafeInteger(lucro * 10000)) return dividirHalfUp(lucro * 10000, receita);
  const zero = BigInt(0);
  const n = BigInt(lucro) * BigInt(10000);
  const d = BigInt(receita);
  const negativo = n < zero;
  const abs = negativo ? -n : n;
  const q = abs / d;
  const r = abs - q * d;
  const arredondado = r * BigInt(2) >= d ? q + BigInt(1) : q;
  return Number(negativo ? -arredondado : arredondado);
}

/** Rateio estimado pela capacidade: fixos × minutos ÷ capacidade (half-up). null sem capacidade. */
export function rateioPorCapacidade(
  custosFixos: number,
  minutos: number,
  capacidadeMinutos: number | null,
): number | null {
  if (capacidadeMinutos === null || capacidadeMinutos <= 0) return null;
  return dividirHalfUp(custosFixos * minutos, capacidadeMinutos);
}

export function calcularLucroAtendimento(
  at: AtendimentoFinanceiro,
  opcoes: { custosFixos?: number; capacidadeMinutos?: number | null } = {},
): LucroAtendimento {
  const receita = at.valor_fechado_centavos;
  const recebido = at.recebimentos.reduce((s, r) => s + r.valor_centavos, 0);
  const aReceber = Math.max(0, receita - recebido);
  const insumos = somaTipo(at.custos, "insumo");
  const comissao = somaTipo(at.custos, "comissao");
  const taxasManuais = somaTipo(at.custos, "taxa");
  const outros = somaTipo(at.custos, "outro");
  const imposto = somaTipo(at.custos, "imposto");
  const taxasRecebimentos = at.recebimentos.reduce((s, r) => s + r.taxa_valor_centavos, 0);
  const taxas = taxasRecebimentos + taxasManuais;
  const custosDiretos = insumos + comissao + taxas + outros + imposto;
  const lucro = receita - custosDiretos;
  const minutos = duracaoMinutos(at.inicio, at.fim);
  return {
    id: at.id,
    minutos,
    receita,
    recebido,
    aReceber,
    insumos,
    comissao,
    taxasRecebimentos,
    taxasManuais,
    taxas,
    outros,
    imposto,
    custosDiretos,
    lucro,
    margemBp: margemBp(lucro, receita),
    rateioEstimado: rateioPorCapacidade(opcoes.custosFixos ?? 0, minutos, opcoes.capacidadeMinutos ?? null),
    taxaParcial: aReceber > 0,
  };
}

// ---------------------------------------------------------------------------
// Competência (lucro do mês)
// ---------------------------------------------------------------------------

export type ResumoCompetencia = {
  quantidade: number;
  minutos: number;
  receita: number;
  insumos: number;
  comissoes: number;
  taxas: number;
  outros: number;
  imposto: number;
  custosDiretos: number;
  /** receita - custosDiretos (= soma dos lucros dos atendimentos) */
  lucroAntesFixos: number;
  custosFixos: number;
  /** parte dos custos fixos do mês ainda sem pago_em */
  fixosEmAberto: number;
  /** LUCRO DO MÊS (exato): lucroAntesFixos - custosFixos */
  lucro: number;
  margemBp: number | null;
  /** quanto dos atendimentos do mês já foi pago (bruto) */
  recebido: number;
  /** quanto dos atendimentos do mês ainda falta pagar */
  aReceber: number;
  /** capacidade do mês em minutos (horário × profissionais), ou null sem horário configurado */
  capacidadeMinutos: number | null;
  /** custos fixos ÷ capacidade, em centavos por hora de agenda (half-up), ou null */
  custoFixoPorHora: number | null;
  /** minutos atendidos ÷ capacidade, em bp (ocupação da agenda), ou null */
  ocupacaoBp: number | null;
  porAtendimento: LucroAtendimento[];
};

/** Ordem estável: início e depois id. */
function ordenarAtendimentos<T extends { inicio: string; id: string }>(lista: T[]): T[] {
  return [...lista].sort((a, b) => {
    const d = new Date(a.inicio).getTime() - new Date(b.inicio).getTime();
    return d !== 0 ? d : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/**
 * @param atendimentos SOMENTE atendimentos realizados cujo início cai no mês (fuso SP).
 * @param despesas despesas com competência no mês (custos fixos).
 * @param capacidadeMinutos capacidade do mês (ver capacidade.ts); null = sem horário configurado.
 */
export function calcularCompetencia(entrada: {
  atendimentos: AtendimentoFinanceiro[];
  despesas: DespesaValor[];
  capacidadeMinutos?: number | null;
}): ResumoCompetencia {
  const lista = ordenarAtendimentos(entrada.atendimentos);
  const custosFixos = entrada.despesas.reduce((s, d) => s + d.valor_centavos, 0);
  const capacidade = entrada.capacidadeMinutos && entrada.capacidadeMinutos > 0 ? entrada.capacidadeMinutos : null;

  const porAtendimento = lista.map((a) => calcularLucroAtendimento(a, { custosFixos, capacidadeMinutos: capacidade }));
  const soma = (k: keyof LucroAtendimento) => porAtendimento.reduce((s, l) => s + (l[k] as number), 0);

  const receita = soma("receita");
  const custosDiretos = soma("custosDiretos");
  const lucroAntesFixos = receita - custosDiretos;
  const lucro = lucroAntesFixos - custosFixos;
  const minutos = soma("minutos");
  return {
    quantidade: lista.length,
    minutos,
    receita,
    insumos: soma("insumos"),
    comissoes: soma("comissao"),
    taxas: soma("taxas"),
    outros: soma("outros"),
    imposto: soma("imposto"),
    custosDiretos,
    lucroAntesFixos,
    custosFixos,
    fixosEmAberto: entrada.despesas.filter((d) => !d.pago_em).reduce((s, d) => s + d.valor_centavos, 0),
    lucro,
    margemBp: margemBp(lucro, receita),
    recebido: soma("recebido"),
    aReceber: soma("aReceber"),
    capacidadeMinutos: capacidade,
    custoFixoPorHora: capacidade ? dividirHalfUp(custosFixos * 60, capacidade) : null,
    ocupacaoBp: capacidade ? dividirHalfUp(minutos * 10000, capacidade) : null,
    porAtendimento,
  };
}

/** Lucro de UM atendimento com a estimativa de custos fixos do mês dele. */
export function lucroDoAtendimentoNoMes(
  id: string,
  entrada: Parameters<typeof calcularCompetencia>[0],
): { lucro: LucroAtendimento | null; resumo: ResumoCompetencia } {
  const resumo = calcularCompetencia(entrada);
  return { lucro: resumo.porAtendimento.find((l) => l.id === id) ?? null, resumo };
}

// ---------------------------------------------------------------------------
// Caixa (dinheiro que entrou e saiu)
// ---------------------------------------------------------------------------

export type TotaisRecebimentos = { quantidade: number; bruto: number; taxas: number; liquido: number };

export type ResumoCaixa = {
  /** recebimentos com recebido_em no mês (bruto) */
  entradas: number;
  taxas: number;
  /** entradas - taxas */
  liquido: number;
  /** despesas (contas) com pago_em no mês */
  saidasContas: number;
  /** compras de insumo pagas no mês (Plano A — não mexem no lucro) */
  comprasInsumos: number;
  /** comissões pagas às profissionais no mês (Plano A — não mexem no lucro) */
  comissoesPagas: number;
  /** outras saídas que não são custo do mês (ex.: retirada, equipamento) */
  outrasSaidas: number;
  /** saidasContas + comprasInsumos + comissoesPagas + outrasSaidas */
  saidas: number;
  /** liquido - saidas */
  saldo: number;
  /** parte das entradas que é sinal de atendimento que ainda não aconteceu (agendado/confirmado) */
  adiantamentos: number;
  /** entradas sem atendimento (ex.: venda de produto) */
  avulsos: number;
  porForma: Partial<Record<FormaPagamento, TotaisRecebimentos>>;
};

export function totalizarRecebimentos(
  lista: Array<Pick<RecebimentoCaixa, "valor_centavos" | "taxa_valor_centavos">>,
): TotaisRecebimentos {
  const bruto = lista.reduce((s, r) => s + r.valor_centavos, 0);
  const taxas = lista.reduce((s, r) => s + r.taxa_valor_centavos, 0);
  return { quantidade: lista.length, bruto, taxas, liquido: bruto - taxas };
}

export function calcularCaixa(entrada: {
  recebimentos: RecebimentoCaixa[];
  despesasPagas: DespesaValor[];
  saidasCaixa?: SaidaCaixaValor[];
}): ResumoCaixa {
  const tot = totalizarRecebimentos(entrada.recebimentos);
  const saidasContas = entrada.despesasPagas.reduce((s, d) => s + d.valor_centavos, 0);
  const operacionais = entrada.saidasCaixa ?? [];
  const somaSaida = (tipo: TipoSaidaCaixa) =>
    operacionais.filter((x) => x.tipo === tipo).reduce((s, x) => s + x.valor_centavos, 0);
  const comprasInsumos = somaSaida("compra_insumo");
  const comissoesPagas = somaSaida("pagamento_comissao");
  const outrasSaidas = somaSaida("outro_nao_lucro");
  const saidas = saidasContas + comprasInsumos + comissoesPagas + outrasSaidas;
  const porForma: ResumoCaixa["porForma"] = {};
  for (const r of entrada.recebimentos) {
    const atual = porForma[r.forma] ?? { quantidade: 0, bruto: 0, taxas: 0, liquido: 0 };
    atual.quantidade += 1;
    atual.bruto += r.valor_centavos;
    atual.taxas += r.taxa_valor_centavos;
    atual.liquido = atual.bruto - atual.taxas;
    porForma[r.forma] = atual;
  }
  return {
    entradas: tot.bruto,
    taxas: tot.taxas,
    liquido: tot.liquido,
    saidasContas,
    comprasInsumos,
    comissoesPagas,
    outrasSaidas,
    saidas,
    saldo: tot.liquido - saidas,
    adiantamentos: entrada.recebimentos
      .filter((r) => r.status_atendimento === "agendado" || r.status_atendimento === "confirmado")
      .reduce((s, r) => s + r.valor_centavos, 0),
    avulsos: entrada.recebimentos
      .filter((r) => r.status_atendimento === null)
      .reduce((s, r) => s + r.valor_centavos, 0),
    porForma,
  };
}

// ---------------------------------------------------------------------------
// A receber ("Ainda vão te pagar")
// ---------------------------------------------------------------------------

export type AReceber = {
  /** soma de tudo que falta receber de atendimentos realizados (qualquer mês) */
  total: number;
  /** quantos atendimentos realizados estão com saldo em aberto */
  quantidade: number;
  /** parte do total que é de atendimentos realizados no mês informado */
  doMes: number;
  quantidadeDoMes: number;
};

/**
 * Quanto ainda vão pagar: para cada atendimento REALIZADO, valor_fechado − recebido (bruto),
 * nunca negativo (pagamento a mais de um atendimento não abate dívida de outro).
 * Conceito ÚNICO usado no Início e no Financeiro: o total (qualquer mês) e a parte do mês.
 */
export function calcularAReceber(
  atendimentos: Array<{ valor_fechado_centavos: number; recebido_centavos: number; inicio?: string }>,
  mes?: Mes,
): AReceber {
  let total = 0;
  let quantidade = 0;
  let doMes = 0;
  let quantidadeDoMes = 0;
  for (const a of atendimentos) {
    const falta = a.valor_fechado_centavos - a.recebido_centavos;
    if (falta > 0) {
      total += falta;
      quantidade += 1;
      if (mes && a.inicio && mesDoInstante(a.inicio) === mes) {
        doMes += falta;
        quantidadeDoMes += 1;
      }
    }
  }
  return { total, quantidade, doMes, quantidadeDoMes };
}

// ---------------------------------------------------------------------------
// Rankings
// ---------------------------------------------------------------------------

export type LinhaRanking = {
  id: string;
  nome: string;
  quantidade: number;
  receita: number;
  /** soma dos lucros dos atendimentos (antes dos custos fixos) */
  lucro: number;
  margemBp: number | null;
};

/** Agrupa o lucro (antes dos custos fixos) por procedimento ou profissional, do maior para o menor. */
export function rankingPor(
  atendimentos: AtendimentoFinanceiro[],
  lucros: LucroAtendimento[],
  chave: "procedimento" | "profissional",
): LinhaRanking[] {
  const porId = new Map(lucros.map((l) => [l.id, l]));
  const grupos = new Map<string, LinhaRanking>();
  for (const a of atendimentos) {
    const l = porId.get(a.id);
    if (!l) continue;
    const ref = a[chave] ?? { id: "-", nome: "Sem cadastro" };
    const g = grupos.get(ref.id) ?? { id: ref.id, nome: ref.nome, quantidade: 0, receita: 0, lucro: 0, margemBp: null };
    g.quantidade += 1;
    g.receita += l.receita;
    g.lucro += l.lucro;
    grupos.set(ref.id, g);
  }
  return [...grupos.values()]
    .map((g) => ({ ...g, margemBp: margemBp(g.lucro, g.receita) }))
    .sort((a, b) => b.lucro - a.lucro || a.nome.localeCompare(b.nome, "pt-BR"));
}

// ---------------------------------------------------------------------------
// Série mensal (gráficos)
// ---------------------------------------------------------------------------

export type PontoSerie = { mes: Mes; faturamento: number; lucro: number; caixa: number };

/** Mês ("AAAA-MM") de um instante, no fuso de SP. */
export function mesDoInstante(iso: string): Mes {
  return dataSP(iso).slice(0, 7);
}

export function montarSerieMensal(entrada: {
  meses: Mes[];
  atendimentos: AtendimentoFinanceiro[];
  /** despesas com `competencia` ("AAAA-MM-01") */
  despesas: Array<DespesaValor & { competencia: string }>;
  /** recebimentos com `recebido_em` */
  recebimentos: Array<RecebimentoCaixa & { recebido_em: string }>;
  /** despesas com `pago_em` */
  despesasPagas: Array<DespesaValor & { pago_em: string }>;
  /** compras de insumo e pagamentos de comissão (Plano A) com `data_pagamento` */
  saidasCaixa?: Array<SaidaCaixaValor & { data_pagamento: string }>;
}): PontoSerie[] {
  return entrada.meses.map((mes) => {
    const comp = calcularCompetencia({
      atendimentos: entrada.atendimentos.filter((a) => mesDoInstante(a.inicio) === mes),
      despesas: entrada.despesas.filter((d) => d.competencia.slice(0, 7) === mes),
    });
    const caixa = calcularCaixa({
      recebimentos: entrada.recebimentos.filter((r) => r.recebido_em.slice(0, 7) === mes),
      despesasPagas: entrada.despesasPagas.filter((d) => d.pago_em.slice(0, 7) === mes),
      saidasCaixa: (entrada.saidasCaixa ?? []).filter((d) => d.data_pagamento.slice(0, 7) === mes),
    });
    return { mes, faturamento: comp.receita, lucro: comp.lucro, caixa: caixa.saldo };
  });
}

// ---------------------------------------------------------------------------
// Comissões (Plano A): geradas x pagas por profissional
// ---------------------------------------------------------------------------

export type LinhaComissao = { membroId: string; nome: string; gerada: number; paga: number; saldo: number };

/**
 * Comissão gerada no mês (custos_atendimento tipo "comissao" dos atendimentos realizados no mês)
 * x pagamentos registrados no mês. Saldo positivo = ainda falta pagar.
 */
export function resumirComissoes(
  geradas: Array<{ membroId: string; nome: string; valor_centavos: number }>,
  pagas: Array<{ membroId: string; nome: string; valor_centavos: number }>,
): LinhaComissao[] {
  const mapa = new Map<string, LinhaComissao>();
  const linha = (id: string, nome: string) => {
    const l = mapa.get(id) ?? { membroId: id, nome, gerada: 0, paga: 0, saldo: 0 };
    mapa.set(id, l);
    return l;
  };
  for (const g of geradas) linha(g.membroId, g.nome).gerada += g.valor_centavos;
  for (const p of pagas) linha(p.membroId, p.nome).paga += p.valor_centavos;
  return [...mapa.values()]
    .map((l) => ({ ...l, saldo: l.gerada - l.paga }))
    .sort((a, b) => b.saldo - a.saldo || a.nome.localeCompare(b.nome, "pt-BR"));
}
