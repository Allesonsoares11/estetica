// Enums do banco: tipos gerados por `npm run db:types` (src/lib/db/tipos.ts).
export type {
  CategoriaDespesa,
  FormaPagamento,
  StatusAtendimento,
  StatusLembrete,
  TipoCustoAtendimento,
  TipoLembrete,
  TipoRecebimento,
} from "@/lib/db/tipos";
import type {
  CategoriaDespesa,
  FormaPagamento,
  StatusAtendimento,
  StatusLembrete,
  TipoCustoAtendimento,
  TipoLembrete,
  TipoRecebimento,
} from "@/lib/db/tipos";

/** Rótulos em português para todos os enums do banco. Use sempre estes na UI. */
export const ROTULO_STATUS_ATENDIMENTO: Record<StatusAtendimento, string> = {
  agendado: "Agendado",
  confirmado: "Confirmado",
  realizado: "Realizado",
  faltou: "Faltou",
  cancelado: "Cancelado",
};

/** Tom do Badge para cada status de atendimento. */
export const TOM_STATUS_ATENDIMENTO: Record<StatusAtendimento, "neutro" | "info" | "sucesso" | "alerta" | "perigo"> = {
  agendado: "neutro",
  confirmado: "info",
  realizado: "sucesso",
  faltou: "alerta",
  cancelado: "perigo",
};

export const ROTULO_FORMA_PAGAMENTO: Record<FormaPagamento, string> = {
  pix: "Pix",
  dinheiro: "Dinheiro",
  debito: "Cartão de débito",
  credito: "Cartão de crédito",
  boleto: "Boleto",
  outro: "Outro",
};

export const ROTULO_TIPO_RECEBIMENTO: Record<TipoRecebimento, string> = {
  sinal: "Sinal",
  parcela: "Parcela",
  quitacao: "Quitação",
  avulso: "Avulso",
};

export const ROTULO_TIPO_CUSTO: Record<TipoCustoAtendimento, string> = {
  insumo: "Insumo",
  comissao: "Comissão",
  taxa: "Taxa",
  imposto: "Imposto",
  outro: "Outro",
};

export const ROTULO_CATEGORIA_DESPESA: Record<CategoriaDespesa, string> = {
  aluguel: "Aluguel",
  salario: "Salário",
  conta: "Conta (luz, água, internet)",
  marketing: "Marketing",
  imposto: "Imposto",
  outro: "Outro",
};

export const ROTULO_TIPO_LEMBRETE: Record<TipoLembrete, string> = {
  retorno: "Retorno",
  confirmacao: "Confirmação",
  feedback: "Feedback",
  aniversario: "Aniversário",
  inativa: "Paciente inativa",
};

export const ROTULO_STATUS_LEMBRETE: Record<StatusLembrete, string> = {
  pendente: "Pendente",
  feito: "Feito",
  ignorado: "Ignorado",
};

/** Converte um Record de rótulos em opções para <Select>. */
export function opcoesDe<T extends string>(rotulos: Record<T, string>): Array<{ valor: T; rotulo: string }> {
  return (Object.entries(rotulos) as Array<[T, string]>).map(([valor, rotulo]) => ({ valor, rotulo }));
}
