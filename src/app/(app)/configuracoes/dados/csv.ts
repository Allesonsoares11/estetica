/**
 * Geração de CSV para exportação de dados (lógica pura, testada em csv.test.ts).
 *
 * Formato pensado para abrir direto no Excel/Google Planilhas em português:
 *   - separador ";" (a vírgula é o separador decimal no Brasil)
 *   - BOM UTF-8 no início (Excel reconhece acentos)
 *   - quebras de linha CRLF
 *   - dinheiro como "1234,56" (sem separador de milhar, sem "R$")
 *   - proteção contra "injeção de fórmula": texto que começa com = + - @ ganha um apóstrofo
 */
import { formatarDataHora, formatarDataISO } from "@/lib/datas";

export const SEPARADOR = ";";
export const BOM = "﻿";

export type Celula = string | number | boolean | null | undefined;

/** Centavos -> "1234,56" (ou "-10,00"). */
export function centavosCSV(centavos: number | null | undefined): string {
  if (centavos == null || !Number.isFinite(centavos)) return "";
  const inteiro = Math.round(centavos);
  const abs = Math.abs(inteiro);
  return `${inteiro < 0 ? "-" : ""}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

/** Basis points -> "4,99" (percentual, sem "%"). */
export function bpCSV(bp: number | null | undefined): string {
  if (bp == null) return "";
  return centavosCSV(bp);
}

/** Coluna date "AAAA-MM-DD" -> "20/10/2026". */
export function dataCSV(data: string | null | undefined): string {
  return data ? formatarDataISO(data) : "";
}

/** timestamptz -> "20/10/2026 14:30" (fuso de São Paulo). */
export function dataHoraCSV(instante: string | null | undefined): string {
  return instante ? formatarDataHora(instante) : "";
}

/** Escapa uma célula para CSV. Números e booleanos não passam pela proteção de fórmula. */
export function celulaCSV(valor: Celula): string {
  if (valor == null) return "";
  if (typeof valor === "boolean") return valor ? "sim" : "não";
  let texto = typeof valor === "number" ? String(valor) : valor;
  if (typeof valor === "string" && /^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  if (/[";\r\n]/.test(texto) || texto !== texto.trim()) {
    texto = `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

/** Monta o CSV completo (com BOM) a partir do cabeçalho e das linhas. */
export function gerarCSV(cabecalho: string[], linhas: Celula[][]): string {
  const todas = [cabecalho, ...linhas].map((l) => l.map(celulaCSV).join(SEPARADOR));
  return BOM + todas.join("\r\n") + "\r\n";
}

/** Nome de arquivo seguro: "pacientes-clinica-bela-2026-10-20.csv". */
export function nomeArquivo(base: string, clinica: string, hoje: string, extensao: string): string {
  const slug = clinica
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base}${slug ? `-${slug}` : ""}-${hoje}.${extensao}`;
}
