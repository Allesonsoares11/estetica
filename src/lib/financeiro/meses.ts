import { adicionarMeses, hojeSP, intervaloDoMesSP, type DataISO } from "@/lib/datas";

/** Mês no formato "AAAA-MM". */
export type Mes = string;

const RE_MES = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function mesValido(valor: unknown): valor is Mes {
  return typeof valor === "string" && RE_MES.test(valor);
}

/** Mês atual em São Paulo ("2026-10"). */
export function mesAtual(agora: Date = new Date()): Mes {
  return hojeSP(agora).slice(0, 7);
}

/** Lê o mês de um searchParam; inválido/ausente -> mês atual. */
export function lerMes(valor: string | string[] | undefined, agora: Date = new Date()): Mes {
  const v = Array.isArray(valor) ? valor[0] : valor;
  return mesValido(v) ? v : mesAtual(agora);
}

export function somarMeses(mes: Mes, n: number): Mes {
  return adicionarMeses(`${mes}-01`, n).slice(0, 7);
}

/** Lista de `n` meses terminando em `mes` (inclusive), do mais antigo ao mais novo. */
export function ultimosMeses(mes: Mes, n: number): Mes[] {
  return Array.from({ length: n }, (_, i) => somarMeses(mes, i - (n - 1)));
}

/**
 * Limites de um mês:
 * - `primeiroDia`/`proximoPrimeiroDia` para colunas date (recebido_em, pago_em, competencia): [a, b)
 * - `inicio`/`fim` (ISO) para colunas timestamptz (atendimentos.inicio), no fuso de SP: [a, b)
 */
export function limitesDoMes(mes: Mes): {
  primeiroDia: DataISO;
  proximoPrimeiroDia: DataISO;
  inicio: string;
  fim: string;
} {
  const primeiroDia = `${mes}-01`;
  const { inicio, fim } = intervaloDoMesSP(mes);
  return {
    primeiroDia,
    proximoPrimeiroDia: adicionarMeses(primeiroDia, 1),
    inicio: inicio.toISOString(),
    fim: fim.toISOString(),
  };
}

const NOMES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "out/26" */
export function mesCurto(mes: Mes): string {
  const [a, m] = mes.split("-");
  return `${NOMES_CURTOS[Number(m) - 1]}/${a.slice(2)}`;
}
