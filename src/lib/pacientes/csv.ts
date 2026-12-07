import { normalizarBusca } from "./busca";
import { validarPaciente, type DadosPaciente } from "./validacao";

/**
 * Importação de pacientes por planilha (CSV).
 * Aceita separador ";" (padrão do Excel em português), "," ou tab, aspas duplas,
 * BOM e quebras de linha Windows. Colunas reconhecidas pelo cabeçalho:
 * nome, telefone (celular/whatsapp/fone), e-mail, nascimento (data de nascimento/aniversário).
 */

/** Divide o texto CSV em linhas e células (respeita aspas). */
export function parseCSV(texto: string, separador?: string): string[][] {
  const s = texto.replace(/^﻿/, "");
  const sep = separador ?? detectarSeparador(s);
  const linhas: string[][] = [];
  let linha: string[] = [];
  let celula = "";
  let emAspas = false;

  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (emAspas) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          celula += '"';
          i++;
        } else {
          emAspas = false;
        }
      } else {
        celula += c;
      }
      continue;
    }
    if (c === '"' && celula.trim() === "") {
      emAspas = true;
      celula = "";
    } else if (c === sep) {
      linha.push(celula);
      celula = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      linha.push(celula);
      linhas.push(linha);
      linha = [];
      celula = "";
    } else {
      celula += c;
    }
  }
  if (celula !== "" || linha.length > 0) {
    linha.push(celula);
    linhas.push(linha);
  }
  return linhas.map((l) => l.map((c) => c.trim()));
}

/** Escolhe o separador mais frequente na primeira linha (fora de aspas). */
export function detectarSeparador(texto: string): string {
  const primeira = texto.split(/\r?\n/, 1)[0] ?? "";
  const semAspas = primeira.replace(/"[^"]*"/g, "");
  const contagens = [";", ",", "\t"].map((sep) => ({ sep, n: semAspas.split(sep).length - 1 }));
  contagens.sort((a, b) => b.n - a.n);
  return contagens[0].n > 0 ? contagens[0].sep : ";";
}

export type CampoCSV = "nome" | "telefone" | "email" | "data_nascimento";

const SINONIMOS: Record<CampoCSV, string[]> = {
  nome: ["nome", "nome completo", "paciente", "cliente", "nome da paciente", "nome do cliente"],
  telefone: ["telefone", "celular", "whatsapp", "whats", "fone", "tel", "contato", "telefone celular"],
  email: ["email", "e-mail", "e mail", "correio eletronico"],
  data_nascimento: [
    "nascimento",
    "data de nascimento",
    "data nascimento",
    "dt nascimento",
    "aniversario",
    "data de aniversario",
    "nasc",
  ],
};

/** Mapeia índices de coluna a partir do cabeçalho. Retorna null se não achar a coluna "nome". */
export function mapearCabecalho(cabecalho: string[]): Partial<Record<CampoCSV, number>> | null {
  const mapa: Partial<Record<CampoCSV, number>> = {};
  cabecalho.forEach((titulo, indice) => {
    const t = normalizarBusca(titulo).replace(/[._]/g, " ").replace(/\s+/g, " ").trim();
    for (const campo of Object.keys(SINONIMOS) as CampoCSV[]) {
      if (mapa[campo] === undefined && SINONIMOS[campo].includes(t)) mapa[campo] = indice;
    }
  });
  return mapa.nome === undefined ? null : mapa;
}

export type LinhaImportacao = {
  /** Número da linha na planilha (1 = cabeçalho). */
  linha: number;
  original: Partial<Record<CampoCSV, string>>;
  dados: DadosPaciente | null;
  erros: string[];
};

export type ResultadoImportacao =
  | { ok: true; linhas: LinhaImportacao[]; validas: number; comErro: number }
  | { ok: false; erro: string };

/** Limite de linhas por importação (evita travar o navegador e o banco). */
export const LIMITE_LINHAS_IMPORTACAO = 2000;

/**
 * Lê o CSV e valida cada linha. Linhas totalmente vazias são ignoradas.
 * Telefones repetidos dentro da própria planilha são marcados como erro
 * (a segunda ocorrência em diante).
 */
export function interpretarCSVPacientes(texto: string, hoje: string): ResultadoImportacao {
  const tabela = parseCSV(texto);
  if (tabela.length === 0 || tabela.every((l) => l.every((c) => c === ""))) {
    return { ok: false, erro: "O arquivo está vazio." };
  }
  const mapa = mapearCabecalho(tabela[0]);
  if (!mapa) {
    return {
      ok: false,
      erro: 'Não encontramos a coluna "nome" na primeira linha. A planilha precisa ter um cabeçalho com nome, telefone, e-mail e nascimento.',
    };
  }
  const corpo = tabela.slice(1);
  if (corpo.length > LIMITE_LINHAS_IMPORTACAO) {
    return {
      ok: false,
      erro: `A planilha tem ${corpo.length} linhas. Importe no máximo ${LIMITE_LINHAS_IMPORTACAO} por vez (divida o arquivo).`,
    };
  }

  const telefonesVistos = new Map<string, number>();
  const linhas: LinhaImportacao[] = [];
  corpo.forEach((celulas, i) => {
    if (celulas.every((c) => c === "")) return;
    const numero = i + 2;
    const pegar = (campo: CampoCSV) => (mapa[campo] === undefined ? "" : (celulas[mapa[campo]!] ?? ""));
    const original = {
      nome: pegar("nome"),
      telefone: pegar("telefone"),
      email: pegar("email"),
      data_nascimento: pegar("data_nascimento"),
    };
    const r = validarPaciente(original, hoje);
    const erros = r.ok ? [] : Object.values(r.campos);
    let dados = r.ok ? r.dados : null;
    if (dados?.telefone) {
      const anterior = telefonesVistos.get(dados.telefone);
      if (anterior !== undefined) {
        erros.push(`Telefone repetido (já aparece na linha ${anterior}).`);
        dados = null;
      } else {
        telefonesVistos.set(dados.telefone, numero);
      }
    }
    linhas.push({ linha: numero, original, dados, erros });
  });

  if (linhas.length === 0) return { ok: false, erro: "A planilha não tem nenhuma paciente abaixo do cabeçalho." };
  const validas = linhas.filter((l) => l.dados).length;
  return { ok: true, linhas, validas, comErro: linhas.length - validas };
}
