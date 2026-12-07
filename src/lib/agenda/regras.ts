/**
 * Regras puras da Agenda (sem acesso a banco) — testadas em regras.test.ts.
 *
 * Decisões:
 * - Conflito de horário: dois atendimentos do MESMO profissional cujos intervalos [inicio, fim)
 *   se sobrepõem. Atendimentos "cancelado" e "faltou" não ocupam a agenda. Encostar
 *   (um termina 10:00, outro começa 10:00) não é conflito.
 * - Só a DONA pode forçar um encaixe em horário ocupado; a recepção recebe o aviso e precisa
 *   escolher outro horário (ou pedir à dona).
 * - Transições de status: o fluxo normal é agendado -> confirmado -> realizado | faltou | cancelado.
 *   "Desfazer" (voltar de realizado/faltou para confirmado e reabrir um cancelado) existe para
 *   corrigir enganos e é exclusivo da dona. Cancelar exige motivo.
 * - Pendência: atendimento cujo horário de término já passou e continua agendado/confirmado.
 */
import type { StatusAtendimento } from "@/lib/rotulos";

export type { StatusAtendimento };

export const STATUS_QUE_OCUPAM_AGENDA: readonly StatusAtendimento[] = ["agendado", "confirmado", "realizado"];
export const STATUS_EM_ABERTO: readonly StatusAtendimento[] = ["agendado", "confirmado"];

/** Fim do atendimento a partir do início e da duração em minutos. */
export function calcularFim(inicio: Date, duracaoMin: number): Date {
  if (!Number.isInteger(duracaoMin) || duracaoMin <= 0) {
    throw new Error("Duração inválida");
  }
  return new Date(inicio.getTime() + duracaoMin * 60_000);
}

/** "14:30" + 45 min -> "15:15" (para mostrar o fim previsto no formulário). Passa da meia-noite com "+1 dia". */
export function somarMinutosHora(hora: string, minutos: number): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hora);
  if (!m || !Number.isFinite(minutos) || minutos <= 0) return null;
  const total = Number(m[1]) * 60 + Number(m[2]) + Math.round(minutos);
  const h = Math.floor(total / 60);
  const min = total % 60;
  const texto = `${String(h % 24).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
  return h >= 24 ? `${texto} (+1 dia)` : texto;
}

/** Intervalos semiabertos [inicio, fim) se sobrepõem? */
export function sobrepoe(aInicio: Date, aFim: Date, bInicio: Date, bFim: Date): boolean {
  return aInicio.getTime() < bFim.getTime() && bInicio.getTime() < aFim.getTime();
}

export type AtendimentoAgenda = {
  id: string;
  profissional_id: string;
  inicio: string;
  fim: string;
  status: StatusAtendimento;
};

/** Atendimentos existentes que conflitam com o horário proposto para o profissional. */
export function encontrarConflitos<T extends AtendimentoAgenda>(
  proposto: { profissionalId: string; inicio: Date; fim: Date; ignorarId?: string | null },
  existentes: readonly T[],
): T[] {
  return existentes.filter(
    (a) =>
      a.id !== proposto.ignorarId &&
      a.profissional_id === proposto.profissionalId &&
      STATUS_QUE_OCUPAM_AGENDA.includes(a.status) &&
      sobrepoe(proposto.inicio, proposto.fim, new Date(a.inicio), new Date(a.fim)),
  );
}

/** Quem pode agendar mesmo havendo conflito (encaixe). */
export function podeForcarEncaixe(papel: string | null): boolean {
  return papel === "dona";
}

const TRANSICOES: Record<StatusAtendimento, readonly StatusAtendimento[]> = {
  agendado: ["confirmado", "realizado", "faltou", "cancelado"],
  confirmado: ["realizado", "faltou", "cancelado"],
  realizado: ["confirmado"],
  faltou: ["confirmado"],
  cancelado: ["agendado"],
};

/** Transições que desfazem um status final (somente a dona). */
export function ehDesfazer(de: StatusAtendimento, para: StatusAtendimento): boolean {
  return (de === "realizado" || de === "faltou" || de === "cancelado") && TRANSICOES[de].includes(para);
}

/**
 * Próximos status possíveis a partir do atual, considerando o papel (espelha o trigger
 * `tg_atendimento_regras` do banco, que é quem garante a regra):
 * - desfazer/reabrir: só a dona;
 * - cancelar: só dona e recepção (a profissional só confirma, realiza ou marca falta);
 * - "realizado": só depois que o horário começou (se `inicio` for informado).
 */
export function transicoesPermitidas(
  de: StatusAtendimento,
  papel: string | null,
  horario?: { inicio: string; agora?: Date },
): StatusAtendimento[] {
  return TRANSICOES[de].filter((para) => {
    if (ehDesfazer(de, para)) return papel === "dona";
    if (para === "cancelado" && papel === "profissional") return false;
    // "realizado" e "faltou" só fazem sentido depois que o horário começou.
    if ((para === "realizado" || para === "faltou") && horario && !jaComecou(horario.inicio, horario.agora))
      return false;
    return true;
  });
}

export function podeMudarStatus(
  de: StatusAtendimento,
  para: StatusAtendimento,
  papel: string | null,
  horario?: { inicio: string; agora?: Date },
): boolean {
  return transicoesPermitidas(de, papel, horario).includes(para);
}

/** O horário do atendimento já começou? (só então dá para marcar "realizado") */
export function jaComecou(inicio: string, agora: Date = new Date()): boolean {
  return new Date(inicio).getTime() <= agora.getTime();
}

/** Teto de valores aceito pelo banco: R$ 10.000.000,00. */
export const VALOR_MAXIMO_CENTAVOS = 1_000_000_000;

/** Valor em centavos válido (inteiro, >= 0 ou > 0, até o teto)? */
export function valorValido(valor: number, { permitirZero = true } = {}): boolean {
  return Number.isSafeInteger(valor) && (permitirZero ? valor >= 0 : valor > 0) && valor <= VALOR_MAXIMO_CENTAVOS;
}

/**
 * Validação do recebimento antes de gravar (o banco repete a regra): não pode passar do que
 * falta receber do atendimento. Atendimento cancelado/faltou não tem nada a receber.
 */
export function validarValorRecebimento(
  valor: number,
  resumo: { falta: number },
): { ok: true } | { ok: false; erro: string } {
  if (!valorValido(valor, { permitirZero: false })) return { ok: false, erro: "Informe o valor recebido." };
  if (valor > resumo.falta) return { ok: false, erro: "Valor maior que o que falta receber deste atendimento." };
  return { ok: true };
}

export function exigeMotivo(para: StatusAtendimento): boolean {
  return para === "cancelado";
}

/** Horário já terminou e ninguém marcou se foi realizado ou se a paciente faltou. */
export function estaPendente(a: { status: StatusAtendimento; fim: string }, agora: Date = new Date()): boolean {
  return STATUS_EM_ABERTO.includes(a.status) && new Date(a.fim).getTime() <= agora.getTime();
}

export type ResumoRecebimento = {
  valorFechado: number;
  recebido: number;
  /** Quanto ainda falta (nunca negativo). */
  falta: number;
  /** Recebido acima do valor fechado (0 se não houver). */
  excedente: number;
  quitado: boolean;
};

/** Valor fechado x recebido (centavos). Atendimento cancelado/faltou não gera "falta receber". */
export function resumirRecebimentos(
  valorFechado: number,
  recebimentos: readonly { valor_centavos: number }[],
  status?: StatusAtendimento,
): ResumoRecebimento {
  const recebido = recebimentos.reduce((s, r) => s + r.valor_centavos, 0);
  const devido = status === "cancelado" || status === "faltou" ? 0 : valorFechado;
  const falta = Math.max(0, devido - recebido);
  return {
    valorFechado,
    recebido,
    falta,
    excedente: Math.max(0, recebido - valorFechado),
    quitado: falta === 0,
  };
}

/** Segunda a domingo da semana que contém a data (AAAA-MM-DD). */
export function diasDaSemana(data: string): string[] {
  const [a, m, d] = data.split("-").map(Number);
  const base = new Date(Date.UTC(a, m - 1, d));
  const deslocamento = (base.getUTCDay() + 6) % 7; // segunda = 0
  return Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(Date.UTC(a, m - 1, d - deslocamento + i));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
  });
}

/** Valida "AAAA-MM-DD" (data real). */
export function dataValida(data: string | null | undefined): data is string {
  if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
  const [a, m, d] = data.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Valida "HH:MM" (00:00–23:59). */
export function horaValida(hora: string | null | undefined): hora is string {
  return !!hora && /^([01]\d|2[0-3]):[0-5]\d$/.test(hora);
}
