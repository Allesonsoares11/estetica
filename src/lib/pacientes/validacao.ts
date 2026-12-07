import { telefoneParaBanco } from "@/lib/whatsapp";
import { cpfParaBanco, validarCPF } from "./cpf";

/** Dados de paciente já normalizados para gravar no banco. */
export type DadosPaciente = {
  nome: string;
  telefone: string | null;
  email: string | null;
  data_nascimento: string | null;
  cpf: string | null;
  observacoes: string | null;
};

export type EntradaPaciente = {
  nome?: string | null;
  telefone?: string | null;
  email?: string | null;
  data_nascimento?: string | null;
  cpf?: string | null;
  observacoes?: string | null;
};

export type ResultadoValidacao =
  | { ok: true; dados: DadosPaciente }
  | { ok: false; campos: Record<string, string> };

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Data válida no calendário ("2026-02-30" é inválida). */
export function dataISOValida(data: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (!m) return false;
  const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(a, mes - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === mes - 1 && dt.getUTCDate() === d;
}

/**
 * Converte data digitada/da planilha em "AAAA-MM-DD".
 * Aceita "31/12/1990", "31-12-1990", "31.12.1990", "31/12/90", "1990-12-31".
 * Ano com 2 dígitos: > ano atual (2 dígitos) vira 19xx. Retorna null se inválida.
 */
export function parseDataBR(texto: string | null | undefined, anoAtual = new Date().getUTCFullYear()): string | null {
  const s = (texto ?? "").trim();
  if (s === "") return null;
  let a: number, m: number, d: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  const br = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
  if (iso) {
    [a, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (br) {
    [d, m, a] = [Number(br[1]), Number(br[2]), Number(br[3])];
    if (br[3].length === 2) {
      const seculoAtual = anoAtual % 100;
      a += a > seculoAtual ? 1900 : 2000;
    }
  } else {
    return null;
  }
  const data = `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return dataISOValida(data) ? data : null;
}

/**
 * Valida e normaliza os dados de uma paciente. `hoje` ("AAAA-MM-DD") serve para rejeitar
 * nascimento no futuro. Telefone e CPF vão só com dígitos.
 */
export function validarPaciente(entrada: EntradaPaciente, hoje: string): ResultadoValidacao {
  const campos: Record<string, string> = {};
  const limpar = (v: string | null | undefined) => {
    const t = (v ?? "").trim();
    return t === "" ? null : t;
  };

  const nome = (entrada.nome ?? "").trim().replace(/\s+/g, " ");
  if (!nome) campos.nome = "Informe o nome.";
  else if (nome.length > 150) campos.nome = "Nome muito longo.";

  const telefoneTexto = limpar(entrada.telefone);
  let telefone: string | null = null;
  if (telefoneTexto) {
    telefone = telefoneParaBanco(telefoneTexto);
    if (!telefone) campos.telefone = "Telefone inválido. Use DDD + número, ex.: (11) 98765-4321.";
  }

  const email = limpar(entrada.email)?.toLowerCase() ?? null;
  if (email && !RE_EMAIL.test(email)) campos.email = "E-mail inválido.";

  const nascTexto = limpar(entrada.data_nascimento);
  let data_nascimento: string | null = null;
  if (nascTexto) {
    data_nascimento = parseDataBR(nascTexto);
    if (!data_nascimento) campos.data_nascimento = "Data de nascimento inválida.";
    else if (data_nascimento > hoje) campos.data_nascimento = "A data de nascimento está no futuro.";
    else if (data_nascimento < "1900-01-01") campos.data_nascimento = "Data de nascimento inválida.";
  }

  const cpfTexto = limpar(entrada.cpf);
  const cpf = cpfParaBanco(cpfTexto);
  if (cpf && !validarCPF(cpf)) campos.cpf = "CPF inválido. Confira os números.";

  const observacoes = limpar(entrada.observacoes);

  if (Object.keys(campos).length > 0) return { ok: false, campos };
  return { ok: true, dados: { nome, telefone, email, data_nascimento, cpf, observacoes } };
}

/** Máscara progressiva de telefone BR enquanto digita: "11987654321" -> "(11) 98765-4321". */
export function mascaraTelefone(texto: string): string {
  const d = texto.replace(/\D/g, "").slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  if (resto.length <= 4) return `(${ddd}) ${resto}`;
  if (d.length <= 10) return `(${ddd}) ${resto.slice(0, 4)}-${resto.slice(4)}`;
  return `(${ddd}) ${resto.slice(0, 5)}-${resto.slice(5)}`;
}
