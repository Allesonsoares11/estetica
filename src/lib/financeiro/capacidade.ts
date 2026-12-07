/**
 * Horário de funcionamento e capacidade de atendimento (lógica pura, testada em capacidade.test.ts).
 *
 * Capacidade do mês = Σ (minutos abertos de cada dia do mês) × nº de profissionais ativos
 * (dona e profissionais; a recepção não atende). É a base do RATEIO ESTIMADO dos custos
 * fixos por atendimento: custos fixos do mês ÷ capacidade em minutos × duração.
 */
import type { DataISO } from "@/lib/datas";
import type { Mes } from "./meses";

/** dia: 0 = domingo ... 6 = sábado; abre/fecha "HH:MM" (fecha > abre). */
export type FaixaHorario = { dia: number; abre: string; fecha: string };
export type HorarioFuncionamento = FaixaHorario[];

export const NOMES_DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;

const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export function minutosDoDia(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}

/** Valida o JSON gravado no banco (ou vindo do formulário). Inválido/vazio -> null. */
export function lerHorario(valor: unknown): HorarioFuncionamento | null {
  if (!Array.isArray(valor)) return null;
  const faixas: HorarioFuncionamento = [];
  for (const item of valor) {
    if (!item || typeof item !== "object") return null;
    const { dia, abre, fecha } = item as Record<string, unknown>;
    if (!Number.isInteger(dia) || (dia as number) < 0 || (dia as number) > 6) return null;
    if (typeof abre !== "string" || typeof fecha !== "string" || !RE_HORA.test(abre) || !RE_HORA.test(fecha)) {
      return null;
    }
    if (minutosDoDia(fecha) <= minutosDoDia(abre)) return null;
    faixas.push({ dia: dia as number, abre, fecha });
  }
  return faixas.length > 0 ? faixas : null;
}

/** Dia da semana (0 = domingo) de uma data "AAAA-MM-DD". */
export function diaDaSemanaNumero(data: DataISO): number {
  const [a, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

/** Minutos abertos em uma data. */
export function minutosAbertosNoDia(data: DataISO, horario: HorarioFuncionamento): number {
  const dia = diaDaSemanaNumero(data);
  return horario.filter((f) => f.dia === dia).reduce((s, f) => s + minutosDoDia(f.fecha) - minutosDoDia(f.abre), 0);
}

/**
 * Capacidade do mês em minutos (todas as profissionais somadas). null quando não há horário
 * configurado ou nenhuma profissional ativa — nesse caso a tela não mostra rateio.
 */
export function capacidadeDoMes(
  mes: Mes,
  horario: HorarioFuncionamento | null,
  profissionaisAtivas: number,
): number | null {
  if (!horario || horario.length === 0 || profissionaisAtivas <= 0) return null;
  const [a, m] = mes.split("-").map(Number);
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  let minutos = 0;
  for (let d = 1; d <= dias; d++) {
    minutos += minutosAbertosNoDia(`${mes}-${String(d).padStart(2, "0")}`, horario);
  }
  return minutos > 0 ? minutos * profissionaisAtivas : null;
}

/**
 * O atendimento (data + hora de início + duração) cai fora do expediente?
 * null = clínica sem horário configurado (não dá para saber). Serve só para AVISAR.
 */
export function foraDoExpediente(
  data: DataISO,
  hora: string,
  duracaoMin: number,
  horario: HorarioFuncionamento | null,
): boolean | null {
  if (!horario || horario.length === 0) return null;
  if (!RE_HORA.test(hora) || !Number.isFinite(duracaoMin) || duracaoMin <= 0) return null;
  const inicio = minutosDoDia(hora);
  const fim = inicio + duracaoMin;
  const dia = diaDaSemanaNumero(data);
  return !horario.some((f) => f.dia === dia && inicio >= minutosDoDia(f.abre) && fim <= minutosDoDia(f.fecha));
}

/** Texto curto do expediente de um dia ("09:00 às 19:00" / "Fechado"). */
export function expedienteDoDia(data: DataISO, horario: HorarioFuncionamento | null): string | null {
  if (!horario) return null;
  const dia = diaDaSemanaNumero(data);
  const faixas = horario.filter((f) => f.dia === dia);
  if (faixas.length === 0) return "fechado";
  return faixas.map((f) => `${f.abre} às ${f.fecha}`).join(" e ");
}

/**
 * Lê o horário do formulário de Configurações › Clínica: campos `dia_N_aberto` ("on"),
 * `dia_N_abre` e `dia_N_fecha` (N = 0..6). Nenhum dia marcado = sem horário (null).
 */
export function horarioDoFormulario(
  ler: (campo: string) => string | null,
): { ok: true; horario: HorarioFuncionamento | null } | { ok: false; erro: string } {
  const faixas: HorarioFuncionamento = [];
  for (let dia = 0; dia <= 6; dia++) {
    if (ler(`dia_${dia}_aberto`) !== "on") continue;
    const abre = (ler(`dia_${dia}_abre`) ?? "").trim();
    const fecha = (ler(`dia_${dia}_fecha`) ?? "").trim();
    if (!RE_HORA.test(abre) || !RE_HORA.test(fecha)) {
      return { ok: false, erro: `Informe a hora de abrir e de fechar de ${NOMES_DIAS_SEMANA[dia].toLowerCase()}.` };
    }
    if (minutosDoDia(fecha) <= minutosDoDia(abre)) {
      return {
        ok: false,
        erro: `Em ${NOMES_DIAS_SEMANA[dia].toLowerCase()}, a hora de fechar precisa ser depois da de abrir.`,
      };
    }
    faixas.push({ dia, abre, fecha });
  }
  return { ok: true, horario: faixas.length ? faixas : null };
}
