import type { StatusAtendimento } from "@/lib/rotulos";

export type OpcaoProcedimento = { id: string; nome: string; preco_centavos: number; duracao_min: number };
export type OpcaoProfissional = { id: string; nome: string; cor: string | null };

/** Atendimento como aparece nas listas da agenda (sem valores — seguro para todos os papéis). */
export type ItemAgenda = {
  id: string;
  inicio: string;
  fim: string;
  status: StatusAtendimento;
  paciente: string;
  procedimento: string;
  profissional: string;
  cor: string | null;
  /** Link do WhatsApp com a mensagem de confirmação (só dona/recepção; null sem telefone). */
  whatsapp?: string | null;
};
