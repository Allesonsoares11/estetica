/**
 * Custos de um procedimento a partir dos valores que A PRÓPRIA CLÍNICA cadastrou
 * (preço, custo dos insumos e comissão). Apenas informativo: o sistema nunca
 * sugere nem calcula preço.
 *
 * Arredondamento igual ao do banco (tg_atendimento_automacoes):
 * custo de cada insumo = round(quantidade × custo_unitario_centavos), por item.
 */

/** Quantidade em milésimos (numeric(12,3) no banco) para fazer contas com inteiros. */
export function quantidadeEmMilesimos(quantidade: number): number {
  return Math.round(quantidade * 1000);
}

/** Custo de um insumo na ficha: round(quantidade × custo unitário), em centavos. */
export function custoItemCentavos(custoUnitarioCentavos: number, quantidade: number): number {
  const q = quantidadeEmMilesimos(quantidade);
  if (q <= 0 || custoUnitarioCentavos <= 0) return 0;
  // (custo × q + 500) / 1000 com inteiros = arredondamento "meio para cima" (como o round do Postgres p/ positivos).
  return Math.floor((custoUnitarioCentavos * q + 500) / 1000);
}

export type ItemFicha = { custoUnitarioCentavos: number; quantidade: number };

/** Soma do custo dos insumos da ficha técnica, em centavos. */
export function custoInsumosCentavos(itens: ItemFicha[]): number {
  return itens.reduce((total, i) => total + custoItemCentavos(i.custoUnitarioCentavos, i.quantidade), 0);
}

/** Comissão em centavos sobre o preço (mesmo arredondamento do banco: round(valor × bp / 10000)). */
export function comissaoCentavos(precoCentavos: number, comissaoBp: number | null | undefined): number {
  if (!comissaoBp || comissaoBp <= 0 || precoCentavos <= 0) return 0;
  return Math.round((precoCentavos * comissaoBp) / 10000);
}

export type ResumoCustos = {
  precoCentavos: number;
  insumosCentavos: number;
  comissaoCentavos: number;
  /** preço − insumos − comissão (pode ser negativo). */
  sobraCentavos: number;
};

/** Resumo "quanto sobra após insumos e comissão", a partir dos valores cadastrados pela clínica. */
export function resumoCustos(precoCentavos: number, itens: ItemFicha[], comissaoBp: number | null | undefined): ResumoCustos {
  const insumos = custoInsumosCentavos(itens);
  const comissao = comissaoCentavos(precoCentavos, comissaoBp);
  return {
    precoCentavos,
    insumosCentavos: insumos,
    comissaoCentavos: comissao,
    sobraCentavos: precoCentavos - insumos - comissao,
  };
}

/** Converte "0,5" / "1.5" / "2" em número com até 3 casas. Retorna null se inválido ou ≤ 0. */
export function parseQuantidade(texto: string | null | undefined): number | null {
  const s = (texto ?? "").trim().replace(",", ".");
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 && n < 1_000_000_000 ? n : null;
}

/** 0.5 -> "0,5"; 2 -> "2"; 1.25 -> "1,25". */
export function formatarQuantidade(quantidade: number): string {
  return (Math.round(quantidade * 1000) / 1000).toString().replace(".", ",");
}

/** Unidades oferecidas no cadastro de insumos. */
export const UNIDADES_INSUMO: Array<{ valor: string; rotulo: string }> = [
  { valor: "ml", rotulo: "ml (mililitro)" },
  { valor: "un", rotulo: "unidade" },
  { valor: "seringa", rotulo: "seringa" },
  { valor: "ampola", rotulo: "ampola" },
  { valor: "g", rotulo: "g (grama)" },
];

/** Rótulo curto de uma unidade ("un" -> "unidade"); unidades antigas/personalizadas aparecem como estão. */
export function rotuloUnidade(unidade: string): string {
  return unidade === "un" ? "unidade" : unidade;
}
