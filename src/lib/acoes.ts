/**
 * Formato padrão de retorno das server actions usadas com formulários
 * (useActionState). Erros esperados viram { ok: false, erro } com mensagem em
 * português para exibir na tela; nunca exponha mensagens cruas do banco.
 */
export type ResultadoAcao<T = undefined> =
  { ok: true; dados?: T; mensagem?: string } | { ok: false; erro: string; campos?: Record<string, string> };

export const estadoInicial: ResultadoAcao<never> | null = null;

/**
 * Traduz erros do Postgres (exceções do driver `pg`, com `code` SQLSTATE) para mensagens
 * amigáveis. Aceita qualquer valor capturado num `catch`; erros sem código SQLSTATE
 * (ex.: conexão) viram a mensagem genérica e vão para o log do servidor.
 */
export function mensagemDeErro(e: unknown): string {
  const erro = (e !== null && typeof e === "object" ? e : {}) as { code?: string; message?: string };
  if (typeof erro.code !== "string" || !/^[0-9A-Z]{5}$/.test(erro.code)) {
    if (e) console.error("[mensagemDeErro]", e);
    return "Ocorreu um erro inesperado. Tente novamente.";
  }
  // Regras do banco (triggers/RPCs com `raise exception '...'`) já vêm com mensagem em português.
  if (erro.code === "P0001" && erro.message) return erro.message;
  // 42501 levantado pelas nossas regras (mensagem própria) x negado pelo Postgres (mensagem técnica).
  if (erro.code === "42501" && erro.message && !/permission denied|row-level security|policy/i.test(erro.message)) {
    return erro.message;
  }
  switch (erro.code) {
    case "42501":
      return "Você não tem permissão para esta ação.";
    case "23505":
      return "Já existe um registro com esses dados.";
    case "23503":
      return "Registro relacionado não encontrado ou em uso.";
    case "23514":
      return "Algum valor informado é inválido.";
    default:
      console.error("[mensagemDeErro]", e);
      return "Ocorreu um erro inesperado. Tente novamente.";
  }
}
