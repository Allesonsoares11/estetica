/**
 * Lembretes via WhatsApp: apenas links wa.me com mensagem pronta (sem API paga).
 * Telefones no banco: somente dígitos com DDD, sem +55 (ex.: "11987654321").
 */

/** Remove tudo que não é dígito. */
export function apenasDigitos(texto: string | null | undefined): string {
  return (texto ?? "").replace(/\D/g, "");
}

/**
 * Normaliza telefone brasileiro para o formato internacional usado pelo wa.me
 * ("5511987654321"). Aceita "(11) 98765-4321", "+55 11 98765-4321", "011987654321".
 * Retorna null se não for um número BR válido (DDD + 8 dígitos fixo ou 9 dígitos celular).
 */
export function normalizarTelefoneBR(telefone: string | null | undefined): string | null {
  let d = apenasDigitos(telefone);
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (d.length >= 11 && d.startsWith("0")) d = d.replace(/^0+/, "");
  if (d.length !== 10 && d.length !== 11) return null;
  const ddd = Number(d.slice(0, 2));
  if (ddd < 11 || ddd > 99) return null;
  if (d.length === 11 && d[2] !== "9") return null;
  return `55${d}`;
}

/** Telefone para gravar no banco: somente dígitos com DDD ("11987654321"), ou null se inválido. */
export function telefoneParaBanco(telefone: string | null | undefined): string | null {
  const n = normalizarTelefoneBR(telefone);
  return n ? n.slice(2) : null;
}

/** Formata para exibição: "(11) 98765-4321" / "(11) 3456-7890". */
export function formatarTelefone(telefone: string | null | undefined): string {
  const n = normalizarTelefoneBR(telefone);
  if (!n) return telefone ?? "";
  const d = n.slice(2);
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  return resto.length === 9
    ? `(${ddd}) ${resto.slice(0, 5)}-${resto.slice(5)}`
    : `(${ddd}) ${resto.slice(0, 4)}-${resto.slice(4)}`;
}

/** Monta o link wa.me com a mensagem pronta. Retorna null se o telefone for inválido. */
export function linkWhatsApp(telefone: string | null | undefined, texto = ""): string | null {
  const numero = normalizarTelefoneBR(telefone);
  if (!numero) return null;
  return texto ? `https://wa.me/${numero}?text=${encodeURIComponent(texto)}` : `https://wa.me/${numero}`;
}

/**
 * Substitui placeholders {chave} de um modelo de mensagem.
 * Placeholders padrão: {nome} {procedimento} {data} {hora} {clinica}.
 * Placeholders sem valor permanecem no texto (para a usuária perceber).
 */
export function preencherModelo(modelo: string, valores: Record<string, string | null | undefined>): string {
  return modelo.replace(/\{(\w+)\}/g, (original, chave: string) => {
    const valor = valores[chave];
    return valor == null || valor === "" ? original : valor;
  });
}

/** Primeiro nome, para mensagens mais pessoais. */
export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? "";
}
