/**
 * Textos e ordenação da tela "Quem chamar hoje". Lógica pura (testada).
 * Datas puras ("AAAA-MM-DD") nunca passam por `new Date()` local.
 */
import { dataSP, diaDaSemana, diferencaEmDias, formatarHora, type DataISO } from "@/lib/datas";
import type { TipoLembrete } from "@/lib/rotulos";

/** "21/10" a partir de "2026-10-21". */
export function diaMes(data: DataISO): string {
  const [, mes, dia] = data.slice(0, 10).split("-");
  return `${dia}/${mes}`;
}

/** "hoje", "amanhã", "ontem", "quinta-feira (22/10)" ou "12/06" (mais de uma semana). */
export function descreverDia(data: DataISO, hoje: DataISO): string {
  const dif = diferencaEmDias(hoje, data);
  if (dif === 0) return "hoje";
  if (dif === 1) return "amanhã";
  if (dif === -1) return "ontem";
  if (dif > 1 && dif < 7) return `${diaDaSemana(data)} (${diaMes(data)})`;
  return diaMes(data);
}

/** Dias de atraso de um lembrete (0 se é para hoje ou futuro). */
export function diasDeAtraso(dataPrevista: DataISO, hoje: DataISO): number {
  return Math.max(0, diferencaEmDias(dataPrevista, hoje));
}

/** "Atrasado 1 dia" / "Atrasado 5 dias" / null. */
export function textoAtraso(dataPrevista: DataISO, hoje: DataISO): string | null {
  const dias = diasDeAtraso(dataPrevista, hoje);
  if (dias === 0) return null;
  return `Atrasado ${dias} ${dias === 1 ? "dia" : "dias"}`;
}

/** Idade completa em `hoje` para uma data de nascimento. */
export function idadeEm(nascimento: DataISO, hoje: DataISO): number {
  const [an, mn, dn] = nascimento.split("-").map(Number);
  const [ah, mh, dh] = hoje.split("-").map(Number);
  let idade = ah - an;
  if (mh < mn || (mh === mn && dh < dn)) idade--;
  return idade;
}

export type ItemMotivo = {
  tipo: TipoLembrete;
  dataPrevista: DataISO;
  procedimento?: string | null;
  /** Instante do atendimento relacionado (timestamptz ISO), se houver. */
  inicioAtendimento?: string | null;
  dataNascimento?: DataISO | null;
};

/**
 * Motivo do lembrete em linguagem simples.
 *   retorno     -> "Fez Limpeza de pele em 12/06 — hora do retorno"
 *   confirmacao -> "Tem Limpeza de pele amanhã às 14:30 — confirme a presença"
 *   feedback    -> "Fez Limpeza de pele em 17/10 — pergunte como ela está"
 *   aniversario -> "Faz 35 anos hoje — mande os parabéns"
 *   inativa     -> "Não vem desde 12/06 (Limpeza de pele) — chame de volta"
 */
export function motivoLembrete(item: ItemMotivo, hoje: DataISO): string {
  const proc = item.procedimento?.trim() || "um procedimento";
  const diaAtend = item.inicioAtendimento ? dataSP(item.inicioAtendimento) : null;

  switch (item.tipo) {
    case "retorno":
      return diaAtend ? `Fez ${proc} em ${diaMes(diaAtend)} — hora do retorno` : "Hora do retorno";
    case "confirmacao":
      return diaAtend && item.inicioAtendimento
        ? `Tem ${proc} ${descreverDia(diaAtend, hoje)} às ${formatarHora(item.inicioAtendimento)} — confirme a presença`
        : "Confirme a presença no próximo horário";
    case "feedback":
      return diaAtend
        ? `Fez ${proc} em ${diaMes(diaAtend)} — pergunte como ela está`
        : "Pergunte como ela está depois do atendimento";
    case "aniversario": {
      const quando = descreverDia(item.dataPrevista, hoje);
      if (item.dataNascimento) {
        const idade = idadeEm(item.dataNascimento, item.dataPrevista);
        if (idade > 0 && idade < 130) {
          const verbo = diferencaEmDias(item.dataPrevista, hoje) > 0 ? "Fez" : "Faz";
          return `${verbo} ${idade} anos ${quando} — mande os parabéns`;
        }
      }
      return `Aniversário ${quando} — mande os parabéns`;
    }
    case "inativa":
      return diaAtend
        ? `Não vem desde ${diaMes(diaAtend)} (${proc}) — chame de volta`
        : "Faz tempo que não vem — chame de volta";
  }
}

/** Ordem dos grupos na tela (confirmação primeiro: é a mais urgente). */
export const ORDEM_TIPOS: TipoLembrete[] = ["confirmacao", "retorno", "feedback", "aniversario", "inativa"];

/** Ordena: atrasados primeiro (mais antigos antes), depois por nome. Não altera o array original. */
export function ordenarLembretes<T extends { dataPrevista: DataISO; nomePaciente: string }>(itens: T[]): T[] {
  return [...itens].sort(
    (a, b) => a.dataPrevista.localeCompare(b.dataPrevista) || a.nomePaciente.localeCompare(b.nomePaciente, "pt-BR"),
  );
}

/** Agrupa por tipo, na ordem de ORDEM_TIPOS, omitindo grupos vazios; cada grupo vem ordenado. */
export function agruparPorTipo<T extends { tipo: TipoLembrete; dataPrevista: DataISO; nomePaciente: string }>(
  itens: T[],
): Array<{ tipo: TipoLembrete; itens: T[] }> {
  return ORDEM_TIPOS.map((tipo) => ({ tipo, itens: ordenarLembretes(itens.filter((i) => i.tipo === tipo)) })).filter(
    (g) => g.itens.length > 0,
  );
}

/** Agrupa por data prevista (crescente), para a aba "Próximos 7 dias". */
export function agruparPorData<T extends { dataPrevista: DataISO; nomePaciente: string }>(
  itens: T[],
): Array<{ data: DataISO; itens: T[] }> {
  const mapa = new Map<DataISO, T[]>();
  for (const item of ordenarLembretes(itens)) {
    const lista = mapa.get(item.dataPrevista) ?? [];
    lista.push(item);
    mapa.set(item.dataPrevista, lista);
  }
  return [...mapa.entries()].map(([data, lista]) => ({ data, itens: lista }));
}
