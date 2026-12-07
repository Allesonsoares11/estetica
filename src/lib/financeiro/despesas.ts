import { adicionarMeses } from "@/lib/datas";
import { ROTULO_CATEGORIA_DESPESA, type CategoriaDespesa } from "@/lib/rotulos";
import { mesValido, type Mes } from "./meses";

export type DespesaEntrada = {
  categoria: CategoriaDespesa;
  descricao: string;
  valor_centavos: number;
  /** "AAAA-MM-01" */
  competencia: string;
  vencimento: string | null;
  pago_em: string | null;
  recorrente: boolean;
};

const RE_DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function dataOuNull(v: unknown): string | null | "invalida" {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) return null;
  return RE_DATA.test(s) ? s : "invalida";
}

/**
 * Valida os campos do formulário de despesa. Recebe strings (FormData já convertido).
 * `valor` vem em centavos (MoneyInput); `competencia` em "AAAA-MM" (input type=month).
 */
export function lerDespesa(
  campos: Record<string, string | undefined>,
): { ok: true; despesa: DespesaEntrada } | { ok: false; erro: string; campos: Record<string, string> } {
  const erros: Record<string, string> = {};
  const categoria = (campos.categoria ?? "") as CategoriaDespesa;
  if (!(categoria in ROTULO_CATEGORIA_DESPESA)) erros.categoria = "Escolha a categoria.";

  const descricao = (campos.descricao ?? "").trim();
  if (!descricao) erros.descricao = "Descreva a despesa.";
  else if (descricao.length > 200) erros.descricao = "Use no máximo 200 caracteres.";

  const valorTxt = (campos.valor ?? "").trim();
  const valor = Number(valorTxt);
  if (valorTxt === "" || !Number.isSafeInteger(valor) || valor < 0) erros.valor = "Informe o valor.";
  else if (valor > 1_000_000_000) erros.valor = "Valor muito alto (até R$ 10 milhões).";

  const comp = (campos.competencia ?? "").trim().slice(0, 7);
  if (!mesValido(comp)) erros.competencia = "Informe o mês da despesa.";

  const vencimento = dataOuNull(campos.vencimento);
  if (vencimento === "invalida") erros.vencimento = "Data inválida.";

  const pago = campos.pago === "on" || campos.pago === "true";
  let pago_em: string | null = null;
  if (pago) {
    const p = dataOuNull(campos.pago_em);
    if (p === "invalida" || p === null) erros.pago_em = "Informe quando foi pago.";
    else pago_em = p;
  }

  if (Object.keys(erros).length > 0) {
    return { ok: false, erro: "Confira os campos destacados.", campos: erros };
  }
  return {
    ok: true,
    despesa: {
      categoria,
      descricao,
      valor_centavos: valor,
      competencia: `${comp}-01`,
      vencimento: vencimento as string | null,
      pago_em,
      recorrente: campos.recorrente === "on" || campos.recorrente === "true",
    },
  };
}

type DespesaExistente = {
  categoria: CategoriaDespesa;
  descricao: string;
  valor_centavos: number;
  competencia: string;
  vencimento: string | null;
  recorrente: boolean;
};

/** Chave usada para não duplicar recorrentes: categoria + descrição (sem caixa/acentos/espaços extras). */
export function chaveDespesa(d: { categoria: string; descricao: string }): string {
  const desc = d.descricao.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  return `${d.categoria}|${desc}`;
}

/**
 * Planeja o lançamento das despesas recorrentes do mês `mesAlvo`: copia as despesas
 * marcadas como recorrentes do mês anterior que ainda não existem no mês alvo (mesma
 * categoria + descrição). O vencimento avança um mês; nada vem marcado como pago.
 */
export function planejarRecorrentes(
  doMesAnterior: DespesaExistente[],
  doMesAlvo: Array<Pick<DespesaExistente, "categoria" | "descricao">>,
  mesAlvo: Mes,
): Array<Omit<DespesaEntrada, "pago_em"> & { pago_em: null }> {
  const existentes = new Set(doMesAlvo.map(chaveDespesa));
  const novas: Array<Omit<DespesaEntrada, "pago_em"> & { pago_em: null }> = [];
  for (const d of doMesAnterior) {
    if (!d.recorrente) continue;
    const chave = chaveDespesa(d);
    if (existentes.has(chave)) continue;
    existentes.add(chave);
    novas.push({
      categoria: d.categoria,
      descricao: d.descricao,
      valor_centavos: d.valor_centavos,
      competencia: `${mesAlvo}-01`,
      vencimento: d.vencimento ? adicionarMeses(d.vencimento, 1) : null,
      pago_em: null,
      recorrente: true,
    });
  }
  return novas;
}
