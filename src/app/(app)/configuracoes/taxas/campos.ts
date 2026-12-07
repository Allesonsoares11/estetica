import type { FormaPagamento } from "@/lib/rotulos";

/** Formas/parcelas exibidas na tela de taxas (crédito de 1x a 12x). */
export const MAX_PARCELAS_CREDITO = 12;

export const CAMPOS_TAXA: Array<{ forma: FormaPagamento; parcelas: number }> = [
  { forma: "debito", parcelas: 1 },
  ...Array.from({ length: MAX_PARCELAS_CREDITO }, (_, i) => ({ forma: "credito" as const, parcelas: i + 1 })),
  { forma: "pix", parcelas: 1 },
  { forma: "boleto", parcelas: 1 },
  { forma: "dinheiro", parcelas: 1 },
  { forma: "outro", parcelas: 1 },
];

export function nomeCampoTaxa(forma: FormaPagamento, parcelas: number): string {
  return `taxa_${forma}_${parcelas}`;
}
