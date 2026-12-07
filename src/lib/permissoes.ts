import type { PapelMembro } from "@/lib/db/tipos";

export type Papel = PapelMembro;

export const NOMES_PAPEL: Record<Papel, string> = {
  dona: "Dona",
  recepcao: "Recepção",
  profissional: "Profissional",
};

/**
 * Atalhos de permissão para a UI (esconder menus/botões). Pode ser usado no
 * cliente e no servidor. A segurança de verdade é a RLS do banco + exigirPapel().
 */
export const permissoes = {
  verFinanceiro: (papel: Papel | null) => papel === "dona",
  registrarRecebimento: (papel: Papel | null) => papel === "dona" || papel === "recepcao",
  editarPacientes: (papel: Papel | null) => papel === "dona" || papel === "recepcao",
  agendar: (papel: Papel | null) => papel === "dona" || papel === "recepcao",
  editarCadastros: (papel: Papel | null) => papel === "dona",
  configurarClinica: (papel: Papel | null) => papel === "dona",
} as const;
