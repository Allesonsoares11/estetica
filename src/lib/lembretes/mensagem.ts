/**
 * Mensagens de lembrete (WhatsApp via link wa.me). Lógica pura — sem acesso ao banco.
 *
 * Placeholders suportados: {nome} {procedimento} {data} {hora} {clinica}.
 * - Aceita variações de maiúsculas/acentos: {Nome}, {CLÍNICA}, { data }.
 * - Placeholder conhecido SEM valor (ex.: {hora} num lembrete de aniversário) vira um
 *   texto neutro ("o horário combinado") para a mensagem nunca sair com chaves para a paciente.
 * - Placeholder desconhecido (ex.: erro de digitação {nme}) fica como está, e a tela de
 *   configuração avisa com `placeholdersDesconhecidos()`.
 */
import { formatarData, formatarHora } from "@/lib/datas";
import { primeiroNome } from "@/lib/whatsapp";
import type { TipoLembrete } from "@/lib/rotulos";

export const PLACEHOLDERS = ["nome", "procedimento", "data", "hora", "clinica"] as const;
export type Placeholder = (typeof PLACEHOLDERS)[number];
export type ValoresMensagem = Partial<Record<Placeholder, string | null | undefined>>;

/** Descrição de cada placeholder para a tela de configuração. */
export const DESCRICAO_PLACEHOLDER: Record<Placeholder, string> = {
  nome: "Primeiro nome da paciente",
  procedimento: "Nome do procedimento",
  data: "Data do atendimento (ex.: 21/10/2026)",
  hora: "Horário do atendimento (ex.: 14:30)",
  clinica: "Nome da sua clínica",
};

/** Texto usado quando o placeholder existe no modelo mas não há valor para ele. */
const SUBSTITUTO: Record<Placeholder, string> = {
  nome: "",
  procedimento: "procedimento",
  data: "a data combinada",
  hora: "o horário combinado",
  clinica: "nossa clínica",
};

const REGEX_PLACEHOLDER = /\{\s*([^{}\s]+)\s*\}/g;

function normalizarChave(chave: string): string {
  return chave.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function ehPlaceholder(chave: string): chave is Placeholder {
  return (PLACEHOLDERS as readonly string[]).includes(chave);
}

/** Lista (sem repetição) dos placeholders do texto que o sistema não conhece. */
export function placeholdersDesconhecidos(modelo: string): string[] {
  const desconhecidos = new Set<string>();
  for (const m of modelo.matchAll(REGEX_PLACEHOLDER)) {
    if (!ehPlaceholder(normalizarChave(m[1]))) desconhecidos.add(m[0]);
  }
  return [...desconhecidos];
}

/** Preenche o modelo de mensagem. Veja as regras no topo do arquivo. */
export function preencherMensagem(modelo: string, valores: ValoresMensagem): string {
  const texto = modelo.replace(REGEX_PLACEHOLDER, (original, chaveBruta: string) => {
    const chave = normalizarChave(chaveBruta);
    if (!ehPlaceholder(chave)) return original;
    const valor = valores[chave]?.trim();
    return valor ? valor : SUBSTITUTO[chave];
  });
  return limparEspacos(texto);
}

/** Arruma espaços sobrando quando um valor ficou vazio: "Olá, !" -> "Olá!". */
function limparEspacos(texto: string): string {
  return texto
    .split("\n")
    .map((linha) =>
      linha
        .replace(/[ \t]{2,}/g, " ")
        .replace(/,\s*([!?.,])/g, "$1")
        .replace(/\s+([!?.,])/g, "$1")
        .trim(),
    )
    .join("\n")
    .trim();
}

/** Dados necessários para montar os valores de um lembrete. */
export type DadosLembrete = {
  nomePaciente: string;
  nomeClinica: string;
  procedimento?: string | null;
  /** Instante do atendimento (timestamptz ISO). */
  inicioAtendimento?: string | null;
};

/** Monta os valores dos placeholders (data/hora no fuso de São Paulo). */
export function valoresDoLembrete(dados: DadosLembrete): ValoresMensagem {
  return {
    nome: primeiroNome(dados.nomePaciente),
    procedimento: dados.procedimento ?? null,
    data: dados.inicioAtendimento ? formatarData(dados.inicioAtendimento) : null,
    hora: dados.inicioAtendimento ? formatarHora(dados.inicioAtendimento) : null,
    clinica: dados.nomeClinica,
  };
}

/** Textos padrão (iguais aos criados pelo banco com a clínica) — usados em "Restaurar padrão". */
export const MODELOS_PADRAO: Record<TipoLembrete, string> = {
  retorno:
    "Olá, {nome}! Tudo bem? Aqui é da {clinica}. Já está na hora do retorno da sua sessão de {procedimento}. Vamos agendar?",
  confirmacao:
    "Olá, {nome}! Passando para confirmar seu horário de {procedimento} em {data} às {hora}, na {clinica}. Podemos confirmar?",
  feedback:
    "Oi, {nome}! Como você está se sentindo depois da sua sessão de {procedimento}? Sua opinião é muito importante para a {clinica}.",
  aniversario: "Feliz aniversário, {nome}! Toda a equipe da {clinica} deseja um dia lindo para você.",
  inativa: "Oi, {nome}! Sentimos sua falta aqui na {clinica}. Que tal agendar um horário para se cuidar?",
};

/** Dados fictícios para a pré-visualização na tela de configuração. */
export const EXEMPLO_PREVIA = {
  nomePaciente: "Fernanda Souza",
  procedimento: "Limpeza de pele",
  inicioAtendimento: "2026-10-21T17:30:00.000Z", // 21/10/2026 14:30 em São Paulo
} as const;
