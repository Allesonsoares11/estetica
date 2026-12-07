import type { TipoLembrete } from "@/lib/rotulos";

/** Lembrete já pronto para exibir (montado no servidor). */
export type ItemLembreteView = {
  id: string;
  tipo: TipoLembrete;
  dataPrevista: string;
  nomePaciente: string;
  pacienteId: string;
  /** Motivo em linguagem simples ("Fez Limpeza de pele em 12/06 — hora do retorno"). */
  motivo: string;
  /** "Atrasado 2 dias" ou null. */
  atraso: string | null;
  /** Mensagem já preenchida com o modelo da clínica. */
  mensagem: string;
  /** Link wa.me com a mensagem (null se o telefone for inválido/ausente). */
  linkWhatsApp: string | null;
  telefoneFormatado: string | null;
};
