/**
 * Dinheiro: SEMPRE inteiro em centavos (number inteiro no TS, bigint no banco).
 * Percentuais: SEMPRE inteiro em basis points (bp): 1% = 100 bp; 4,99% = 499 bp.
 * Nunca faça contas de dinheiro com float em reais.
 */

/** Formata centavos como "R$ 1.234,56" (espaço comum; saída idêntica no servidor e no cliente). */
export function formatBRL(centavos: number, opcoes: { simbolo?: boolean } = {}): string {
  const { simbolo = true } = opcoes;
  if (!Number.isFinite(centavos)) return simbolo ? "R$ 0,00" : "0,00";
  const inteiro = Math.round(centavos);
  const negativo = inteiro < 0;
  const abs = Math.abs(inteiro);
  const reais = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const cents = (abs % 100).toString().padStart(2, "0");
  const numero = `${reais},${cents}`;
  return `${negativo ? "-" : ""}${simbolo ? "R$ " : ""}${numero}`;
}

/**
 * Converte texto digitado em reais para centavos. Aceita "1.234,56", "1234,56",
 * "R$ 1.234,56", "1234", "12,5", "-10,00". Sem vírgula, um ponto seguido de
 * exatamente 3 dígitos é separador de milhar ("1.234" = R$ 1.234,00); com 1-2
 * dígitos é decimal ("1234.5" = R$ 1.234,50). Retorna null se inválido/vazio.
 */
export function parseBRL(texto: string | null | undefined): number | null {
  if (texto == null) return null;
  let s = String(texto).replace(/R\$/gi, "").replace(/[\s ]/g, "");
  if (s === "") return null;

  let negativo = false;
  if (s.startsWith("-")) {
    negativo = true;
    s = s.slice(1);
  }

  let parteInteira: string;
  let parteDecimal = "";

  if (s.includes(",")) {
    const partes = s.split(",");
    if (partes.length !== 2) return null;
    parteInteira = partes[0];
    parteDecimal = partes[1];
    if (parteInteira !== "" && !/^\d{1,3}(\.\d{3})*$/.test(parteInteira) && !/^\d+$/.test(parteInteira)) {
      return null;
    }
    parteInteira = parteInteira.replace(/\./g, "");
  } else if (s.includes(".")) {
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      parteInteira = s.replace(/\./g, "");
    } else if (/^\d*\.\d{1,2}$/.test(s)) {
      [parteInteira, parteDecimal] = s.split(".");
    } else {
      return null;
    }
  } else {
    parteInteira = s;
  }

  if (parteInteira === "") parteInteira = "0";
  if (!/^\d+$/.test(parteInteira) || !/^\d{0,2}$/.test(parteDecimal)) return null;

  const centavos = Number(parteInteira) * 100 + Number(parteDecimal.padEnd(2, "0") || "0");
  if (!Number.isSafeInteger(centavos)) return null;
  return negativo ? -centavos : centavos;
}

/** Centavos -> texto para campo de edição, sem símbolo: 123456 -> "1.234,56". */
export function centavosParaTexto(centavos: number | null | undefined): string {
  if (centavos == null) return "";
  return formatBRL(centavos, { simbolo: false });
}

/** Aplica um percentual em bp sobre um valor em centavos, arredondando para o centavo mais próximo. */
export function aplicarBp(centavos: number, bp: number): number {
  return Math.round((centavos * bp) / 10000);
}

/** Formata bp como percentual: 499 -> "4,99%"; 3000 -> "30%". */
export function formatPercentual(bp: number): string {
  const inteiro = Math.trunc(bp / 100);
  const resto = Math.abs(bp % 100);
  const sinal = bp < 0 && inteiro === 0 ? "-" : "";
  return resto === 0
    ? `${sinal}${inteiro}%`
    : `${sinal}${inteiro},${resto.toString().padStart(2, "0").replace(/0$/, "")}%`;
}

/** Converte "4,99" / "4.99" / "30" / "30%" em bp (499 / 3000). Retorna null se inválido. */
export function parsePercentual(texto: string | null | undefined): number | null {
  if (texto == null) return null;
  const s = String(texto).replace(/[%\s]/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  const [inteiro, dec = ""] = s.replace("-", "").split(".");
  const bp = Number(inteiro) * 100 + Number(dec.padEnd(2, "0"));
  return s.startsWith("-") ? -bp : bp;
}
