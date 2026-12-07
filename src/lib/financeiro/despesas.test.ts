import { describe, expect, it } from "vitest";
import { chaveDespesa, lerDespesa, planejarRecorrentes } from "./despesas";

describe("lerDespesa", () => {
  it("aceita despesa válida e normaliza competência", () => {
    const r = lerDespesa({
      categoria: "aluguel",
      descricao: "  Aluguel da sala ",
      valor: "350000",
      competencia: "2026-10",
      vencimento: "2026-10-05",
      pago: "on",
      pago_em: "2026-10-05",
      recorrente: "on",
    });
    expect(r).toEqual({
      ok: true,
      despesa: {
        categoria: "aluguel",
        descricao: "Aluguel da sala",
        valor_centavos: 350000,
        competencia: "2026-10-01",
        vencimento: "2026-10-05",
        pago_em: "2026-10-05",
        recorrente: true,
      },
    });
  });

  it("aponta campos inválidos", () => {
    const r = lerDespesa({ categoria: "xx", descricao: "", valor: "", competencia: "2026-13", pago: "on" });
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(Object.keys(r.campos).sort()).toEqual(["categoria", "competencia", "descricao", "pago_em", "valor"]);
  });

  it("sem marcar 'pago' ignora a data de pagamento", () => {
    const r = lerDespesa({
      categoria: "conta",
      descricao: "Luz",
      valor: "45000",
      competencia: "2026-10",
      pago_em: "2026-10-01",
    });
    expect(r.ok && r.despesa.pago_em).toBe(null);
  });
});

describe("planejarRecorrentes", () => {
  const anteriores = [
    {
      categoria: "aluguel" as const,
      descricao: "Aluguel da sala",
      valor_centavos: 350000,
      competencia: "2026-09-01",
      vencimento: "2026-09-05",
      recorrente: true,
    },
    {
      categoria: "conta" as const,
      descricao: "Energia elétrica",
      valor_centavos: 45000,
      competencia: "2026-09-01",
      vencimento: "2026-09-30",
      recorrente: true,
    },
    {
      categoria: "outro" as const,
      descricao: "Conserto",
      valor_centavos: 10000,
      competencia: "2026-09-01",
      vencimento: null,
      recorrente: false,
    },
  ];

  it("copia só recorrentes, avança vencimento e não marca pago", () => {
    const novas = planejarRecorrentes(anteriores, [], "2026-10");
    expect(novas).toHaveLength(2);
    expect(novas[0]).toMatchObject({
      competencia: "2026-10-01",
      vencimento: "2026-10-05",
      pago_em: null,
      recorrente: true,
    });
    expect(novas[1].vencimento).toBe("2026-10-30");
  });

  it("não duplica o que já existe (ignorando maiúsculas, acentos e espaços)", () => {
    const novas = planejarRecorrentes(anteriores, [{ categoria: "conta", descricao: " energia  eletrica" }], "2026-10");
    expect(novas.map((n) => n.descricao)).toEqual(["Aluguel da sala"]);
    expect(planejarRecorrentes(anteriores, novas.concat(), "2026-10").map((n) => n.descricao)).toEqual([
      "Energia elétrica",
    ]);
  });

  it("rodar duas vezes não cria nada na segunda", () => {
    const primeira = planejarRecorrentes(anteriores, [], "2026-10");
    expect(planejarRecorrentes(anteriores, primeira, "2026-10")).toHaveLength(0);
  });

  it("vencimento no dia 31 vira o último dia do mês seguinte", () => {
    const n = planejarRecorrentes(
      [{ ...anteriores[0], competencia: "2026-01-01", vencimento: "2026-01-31" }],
      [],
      "2026-02",
    );
    expect(n[0].vencimento).toBe("2026-02-28");
    expect(chaveDespesa({ categoria: "a", descricao: "Ação  X" })).toBe("a|acao x");
  });
});
