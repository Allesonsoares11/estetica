import { describe, expect, it } from "vitest";
import {
  comissaoCentavos,
  custoInsumosCentavos,
  custoItemCentavos,
  formatarQuantidade,
  parseQuantidade,
  resumoCustos,
} from "./custos";

describe("custo de insumos", () => {
  it("multiplica quantidade pelo custo unitário, arredondando ao centavo (como o banco)", () => {
    expect(custoItemCentavos(1200, 20)).toBe(24000); // 20 UI × R$ 12,00
    expect(custoItemCentavos(45000, 0.5)).toBe(22500);
    expect(custoItemCentavos(333, 0.5)).toBe(167); // 166,5 -> 167 (meio para cima)
    expect(custoItemCentavos(800, 2.125)).toBe(1700);
    expect(custoItemCentavos(1, 0.001)).toBe(0);
    expect(custoItemCentavos(0, 3)).toBe(0);
  });
  it("evita erro de ponto flutuante", () => {
    // 0.1 + 0.2 em float daria problema; em milésimos é exato
    expect(custoItemCentavos(1000, 0.3)).toBe(300);
    expect(custoItemCentavos(105, 1.005)).toBe(106); // 105,525 -> 106
  });
  it("soma a ficha técnica", () => {
    expect(
      custoInsumosCentavos([
        { custoUnitarioCentavos: 500, quantidade: 2 },
        { custoUnitarioCentavos: 1200, quantidade: 20 },
      ]),
    ).toBe(25000);
    expect(custoInsumosCentavos([])).toBe(0);
  });
});

describe("comissão e sobra", () => {
  it("comissão em bp sobre o preço", () => {
    expect(comissaoCentavos(100000, 3000)).toBe(30000);
    expect(comissaoCentavos(99999, 2500)).toBe(25000); // 24999,75 -> 25000
    expect(comissaoCentavos(100000, null)).toBe(0);
    expect(comissaoCentavos(0, 3000)).toBe(0);
  });
  it("sobra = preço − insumos − comissão (usa só valores cadastrados)", () => {
    expect(resumoCustos(120000, [{ custoUnitarioCentavos: 1200, quantidade: 20 }], 2500)).toEqual({
      precoCentavos: 120000,
      insumosCentavos: 24000,
      comissaoCentavos: 30000,
      sobraCentavos: 66000,
    });
  });
  it("sobra pode ser negativa (sem esconder do usuário)", () => {
    expect(resumoCustos(10000, [{ custoUnitarioCentavos: 45000, quantidade: 1 }], null).sobraCentavos).toBe(-35000);
  });
});

describe("quantidade", () => {
  it("parse aceita vírgula e até 3 casas", () => {
    expect(parseQuantidade("0,5")).toBe(0.5);
    expect(parseQuantidade("2")).toBe(2);
    expect(parseQuantidade("1.125")).toBe(1.125);
    expect(parseQuantidade("1,2345")).toBeNull();
    expect(parseQuantidade("0")).toBeNull();
    expect(parseQuantidade("-1")).toBeNull();
    expect(parseQuantidade("abc")).toBeNull();
  });
  it("formata", () => {
    expect(formatarQuantidade(0.5)).toBe("0,5");
    expect(formatarQuantidade(2)).toBe("2");
  });
});
