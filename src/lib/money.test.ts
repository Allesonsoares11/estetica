import { describe, expect, it } from "vitest";
import { aplicarBp, centavosParaTexto, formatBRL, formatPercentual, parseBRL, parsePercentual } from "./money";

describe("formatBRL", () => {
  it("formata centavos em reais", () => {
    expect(formatBRL(123456)).toBe("R$ 1.234,56");
    expect(formatBRL(0)).toBe("R$ 0,00");
    expect(formatBRL(5)).toBe("R$ 0,05");
    expect(formatBRL(100000000)).toBe("R$ 1.000.000,00");
  });
  it("formata negativos e sem símbolo", () => {
    expect(formatBRL(-1050)).toBe("-R$ 10,50");
    expect(formatBRL(123456, { simbolo: false })).toBe("1.234,56");
    expect(centavosParaTexto(990)).toBe("9,90");
    expect(centavosParaTexto(null)).toBe("");
  });
});

describe("parseBRL", () => {
  it.each([
    ["1.234,56", 123456],
    ["1234,56", 123456],
    ["R$ 1.234,56", 123456],
    ["R$ 1.234,56", 123456],
    ["1234", 123400],
    ["12,5", 1250],
    [",99", 99],
    ["0,01", 1],
    ["1.234", 123400],
    ["1.234.567", 123456700],
    ["1234.5", 123450],
    ["1234.56", 123456],
    ["-10,00", -1000],
    [" 150 ", 15000],
  ])("%s -> %d centavos", (entrada, esperado) => {
    expect(parseBRL(entrada)).toBe(esperado);
  });

  it.each(["", "   ", "abc", "1,2,3", "12,345", "1.23.4", "1..2", null, undefined])("inválido: %s", (entrada) => {
    expect(parseBRL(entrada)).toBeNull();
  });

  it("ida e volta", () => {
    for (const v of [0, 1, 99, 100, 123456, 987654321]) {
      expect(parseBRL(formatBRL(v))).toBe(v);
    }
  });
});

describe("percentuais em bp", () => {
  it("aplica bp com arredondamento", () => {
    expect(aplicarBp(10000, 499)).toBe(499);
    expect(aplicarBp(12345, 349)).toBe(431); // 430,84 -> 431
    expect(aplicarBp(120000, 3000)).toBe(36000);
  });
  it("formata e interpreta percentuais", () => {
    expect(formatPercentual(499)).toBe("4,99%");
    expect(formatPercentual(3000)).toBe("30%");
    expect(formatPercentual(250)).toBe("2,5%");
    expect(parsePercentual("4,99")).toBe(499);
    expect(parsePercentual("30%")).toBe(3000);
    expect(parsePercentual("2.5")).toBe(250);
    expect(parsePercentual("abc")).toBeNull();
  });
});
