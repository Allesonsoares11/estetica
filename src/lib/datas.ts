/**
 * Datas e fuso horário.
 * - No banco: timestamptz (instantes) e date (datas puras "AAAA-MM-DD").
 * - Na tela: sempre no fuso America/Sao_Paulo, formato brasileiro.
 * - NUNCA faça `new Date("2026-10-20")` para exibir uma coluna date: isso é meia-noite UTC
 *   e aparece como dia 19 no Brasil. Use formatarDataISO("2026-10-20").
 */

export const FUSO = "America/Sao_Paulo";

/** Data pura no formato "AAAA-MM-DD". */
export type DataISO = string;

type Entrada = Date | string | number;

function paraDate(valor: Entrada): Date {
  return valor instanceof Date ? valor : new Date(valor);
}

const fmtPartes = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function partesSP(valor: Entrada) {
  const partes = Object.fromEntries(fmtPartes.formatToParts(paraDate(valor)).map((p) => [p.type, p.value]));
  return {
    ano: Number(partes.year),
    mes: Number(partes.month),
    dia: Number(partes.day),
    hora: Number(partes.hour),
    minuto: Number(partes.minute),
    segundo: Number(partes.second),
  };
}

const pad = (n: number) => n.toString().padStart(2, "0");

/** Data (AAAA-MM-DD) de um instante no fuso de São Paulo. */
export function dataSP(valor: Entrada): DataISO {
  const p = partesSP(valor);
  return `${p.ano}-${pad(p.mes)}-${pad(p.dia)}`;
}

/** Hoje (AAAA-MM-DD) em São Paulo. */
export function hojeSP(agora: Entrada = new Date()): DataISO {
  return dataSP(agora);
}

/** "14:30" (hora local de SP) de um instante. */
export function horaSP(valor: Entrada): string {
  const p = partesSP(valor);
  return `${pad(p.hora)}:${pad(p.minuto)}`;
}

/** "20/10/2026" a partir de um instante (timestamptz). */
export function formatarData(valor: Entrada): string {
  const p = partesSP(valor);
  return `${pad(p.dia)}/${pad(p.mes)}/${p.ano}`;
}

/** "14:30" a partir de um instante (timestamptz). */
export function formatarHora(valor: Entrada): string {
  return horaSP(valor);
}

/** "20/10/2026 14:30" a partir de um instante (timestamptz). */
export function formatarDataHora(valor: Entrada): string {
  return `${formatarData(valor)} ${formatarHora(valor)}`;
}

/** "20/10/2026" a partir de uma coluna date ("2026-10-20"), sem conversão de fuso. */
export function formatarDataISO(data: DataISO): string {
  const [ano, mes, dia] = data.slice(0, 10).split("-");
  return `${dia}/${mes}/${ano}`;
}

const DIAS_SEMANA = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
];
const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** "terça-feira" para uma data "AAAA-MM-DD". */
export function diaDaSemana(data: DataISO): string {
  const [a, m, d] = data.split("-").map(Number);
  return DIAS_SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
}

/** "outubro de 2026" para "2026-10" ou "2026-10-01". */
export function nomeDoMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES[m - 1]} de ${a}`;
}

/** Soma dias a uma data pura. */
export function adicionarDias(data: DataISO, dias: number): DataISO {
  const [a, m, d] = data.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d + dias));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** Soma meses a uma data pura, limitando ao último dia do mês. */
export function adicionarMeses(data: DataISO, meses: number): DataISO {
  const [a, m, d] = data.split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
  const ultimoDia = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  return `${alvo.getUTCFullYear()}-${pad(alvo.getUTCMonth() + 1)}-${pad(Math.min(d, ultimoDia))}`;
}

/** Diferença em dias (b - a) entre duas datas puras. */
export function diferencaEmDias(a: DataISO, b: DataISO): number {
  const [a1, m1, d1] = a.split("-").map(Number);
  const [a2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000);
}

/** Competência (primeiro dia do mês) de uma data: "2026-10-20" -> "2026-10-01". */
export function competencia(data: DataISO): DataISO {
  return `${data.slice(0, 7)}-01`;
}

/**
 * Converte data + hora locais de São Paulo em instante (Date).
 * combinarDataHoraSP("2026-10-20", "14:30") -> 2026-10-20T17:30:00.000Z
 * Use `.toISOString()` para gravar em colunas timestamptz.
 */
export function combinarDataHoraSP(data: DataISO, hora = "00:00"): Date {
  const [a, m, d] = data.split("-").map(Number);
  const [h, min] = hora.split(":").map(Number);
  const alvoUTC = Date.UTC(a, m - 1, d, h, min);
  // Descobre o deslocamento do fuso nesse instante (funciona inclusive com horário de verão).
  let palpite = alvoUTC;
  for (let i = 0; i < 2; i++) {
    const p = partesSP(palpite);
    const comoUTC = Date.UTC(p.ano, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo);
    palpite += alvoUTC - comoUTC;
  }
  return new Date(palpite);
}

/** Instantes [inicio, fim) de um dia em São Paulo — use para filtrar colunas timestamptz. */
export function intervaloDoDiaSP(data: DataISO): { inicio: Date; fim: Date } {
  return { inicio: combinarDataHoraSP(data), fim: combinarDataHoraSP(adicionarDias(data, 1)) };
}

/** Instantes [inicio, fim) de um mês ("2026-10" ou "2026-10-xx") em São Paulo. */
export function intervaloDoMesSP(mes: string): { inicio: Date; fim: Date } {
  const primeiro = `${mes.slice(0, 7)}-01`;
  return { inicio: combinarDataHoraSP(primeiro), fim: combinarDataHoraSP(adicionarMeses(primeiro, 1)) };
}

/** Só a primeira letra maiúscula ("quinta-feira" -> "Quinta-feira"). Não use `capitalize` do CSS. */
export function primeiraMaiuscula(texto: string): string {
  return texto ? texto.charAt(0).toLocaleUpperCase("pt-BR") + texto.slice(1) : texto;
}

/** "Outubro de 2026" (para títulos). */
export function nomeDoMesTitulo(mes: string): string {
  return primeiraMaiuscula(nomeDoMes(mes));
}

/** "Quinta-feira" para uma data "AAAA-MM-DD". */
export function diaDaSemanaTitulo(data: DataISO): string {
  return primeiraMaiuscula(diaDaSemana(data));
}

/** "Quinta-feira, 22/10/2026" (sem espaço antes da vírgula). */
export function dataComDiaDaSemana(data: DataISO): string {
  return `${diaDaSemanaTitulo(data)}, ${formatarDataISO(data)}`;
}
