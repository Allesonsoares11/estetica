/**
 * Busca de pacientes por nome ou telefone, tolerante a acentos e maiúsculas.
 * Lógica pura (roda no navegador sobre a lista já carregada, para ser instantânea).
 */

/** "  Márcia  da   CONCEIÇÃO " -> "marcia da conceicao". */
export function normalizarBusca(texto: string | null | undefined): string {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9@.\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type PacienteBuscavel = { nome: string; telefone: string | null; email?: string | null };

/** Texto pré-processado de uma paciente para comparação rápida. */
export function chaveBusca(p: PacienteBuscavel): { texto: string; digitos: string } {
  return {
    texto: normalizarBusca(`${p.nome} ${p.email ?? ""}`),
    digitos: (p.telefone ?? "").replace(/\D/g, ""),
  };
}

/**
 * A paciente casa com o termo?
 * - Termo com 3+ dígitos (e só dígitos/pontuação de telefone): procura no telefone.
 * - Senão: cada palavra do termo precisa aparecer no nome/e-mail (em qualquer ordem).
 */
export function casaBusca(chave: { texto: string; digitos: string }, termo: string): boolean {
  const t = termo.trim();
  if (t === "") return true;
  const soDigitos = t.replace(/\D/g, "");
  if (/^[\d\s()+.-]+$/.test(t) && soDigitos.length >= 3) {
    // Ignora o +55 se a pessoa colar o número completo.
    const alvo = soDigitos.length >= 12 && soDigitos.startsWith("55") ? soDigitos.slice(2) : soDigitos;
    return chave.digitos.includes(alvo);
  }
  const palavras = normalizarBusca(t).split(" ").filter(Boolean);
  return palavras.every((p) => chave.texto.includes(p));
}

/** Filtra uma lista de pacientes pelo termo (mantém a ordem original). */
export function filtrarPacientes<T extends PacienteBuscavel>(lista: T[], termo: string): T[] {
  if (termo.trim() === "") return lista;
  return lista.filter((p) => casaBusca(chaveBusca(p), termo));
}
