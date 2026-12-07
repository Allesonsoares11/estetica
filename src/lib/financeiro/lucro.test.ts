import { describe, expect, it } from "vitest";
import { dividirHalfUp, percentualHalfUp, repartirMaiorResto } from "./arredondamento";
import {
  calcularAReceber,
  calcularCaixa,
  calcularCompetencia,
  calcularLucroAtendimento,
  duracaoMinutos,
  margemBp,
  mesDoInstante,
  montarSerieMensal,
  rankingPor,
  rateioPorCapacidade,
  resumirComissoes,
  type AtendimentoFinanceiro,
} from "./lucro";
import { lerMes, limitesDoMes, mesValido, somarMeses, ultimosMeses } from "./meses";

let seq = 0;
function at(p: Partial<AtendimentoFinanceiro> & { minutos?: number } = {}): AtendimentoFinanceiro {
  seq += 1;
  const inicio = p.inicio ?? `2026-10-${String((seq % 27) + 1).padStart(2, "0")}T13:00:00.000Z`;
  const fim = p.fim ?? new Date(new Date(inicio).getTime() + (p.minutos ?? 60) * 60000).toISOString();
  return {
    id: p.id ?? `a${String(seq).padStart(4, "0")}`,
    inicio,
    fim,
    valor_fechado_centavos: p.valor_fechado_centavos ?? 10000,
    procedimento: p.procedimento ?? { id: "p1", nome: "Limpeza de pele" },
    profissional: p.profissional ?? { id: "m1", nome: "Camila" },
    paciente: p.paciente ?? { id: "c1", nome: "Ana" },
    custos: p.custos ?? [],
    recebimentos: p.recebimentos ?? [],
  };
}

describe("arredondamento half-up", () => {
  it("arredonda o meio centavo para longe do zero", () => {
    expect(dividirHalfUp(5, 10)).toBe(1);
    expect(dividirHalfUp(15, 10)).toBe(2);
    expect(dividirHalfUp(14, 10)).toBe(1);
    expect(dividirHalfUp(-5, 10)).toBe(-1);
    expect(dividirHalfUp(-14, 10)).toBe(-1);
    expect(dividirHalfUp(7, -2)).toBe(-4);
  });

  it("aplica percentual em bp como o round() do Postgres", () => {
    expect(percentualHalfUp(15000, 600)).toBe(900); // 6% de 150,00
    expect(percentualHalfUp(18050, 349)).toBe(630); // 629,945 -> 630
    expect(percentualHalfUp(18030, 349)).toBe(629); // 629,247 -> 629
    expect(percentualHalfUp(50, 100)).toBe(1); // 0,5 centavo -> 1
    expect(percentualHalfUp(49, 100)).toBe(0);
    expect(percentualHalfUp(12345, 0)).toBe(0);
  });

  it("recusa valores não inteiros e divisão por zero", () => {
    expect(() => dividirHalfUp(1.5, 2)).toThrow();
    expect(() => dividirHalfUp(1, 0)).toThrow();
  });

  it("maior resto: soma sempre exata", () => {
    expect(repartirMaiorResto(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(repartirMaiorResto(1000, [60, 45, 30])).toEqual([445, 333, 222]);
    expect(repartirMaiorResto(1, [1, 1])).toEqual([1, 0]);
    expect(repartirMaiorResto(500, [0, 0])).toEqual([0, 0]);
    expect(repartirMaiorResto(0, [10, 20])).toEqual([0, 0]);
    expect(repartirMaiorResto(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    const partes = repartirMaiorResto(1_234_567, [7, 13, 29, 31, 60, 45]);
    expect(partes.reduce((a, b) => a + b, 0)).toBe(1_234_567);
  });
});

describe("lucro por atendimento (antes dos custos fixos)", () => {
  it("valor fechado − insumos − comissão − taxas − imposto GRAVADO", () => {
    const l = calcularLucroAtendimento(
      at({
        valor_fechado_centavos: 120000,
        custos: [
          { tipo: "insumo", valor_centavos: 60000 },
          { tipo: "insumo", valor_centavos: 500 },
          { tipo: "comissao", valor_centavos: 30000 },
          // imposto congelado pelo banco no dia em que virou realizado (6%)
          { tipo: "imposto", valor_centavos: 7200 },
        ],
        // crédito 3x 7,99% calculado pelo banco: round(120000 * 799 / 10000) = 9588
        recebimentos: [{ valor_centavos: 120000, taxa_valor_centavos: 9588, recebido_em: "2026-10-05" }],
      }),
    );
    expect(l).toMatchObject({
      receita: 120000,
      insumos: 60500,
      comissao: 30000,
      taxas: 9588,
      imposto: 7200,
      custosDiretos: 60500 + 30000 + 9588 + 7200,
      lucro: 120000 - 60500 - 30000 - 9588 - 7200,
      rateioEstimado: null,
      recebido: 120000,
      aReceber: 0,
      taxaParcial: false,
    });
  });

  it("imposto vem do custo gravado: mudar a alíquota depois não altera o atendimento", () => {
    const antes = at({ valor_fechado_centavos: 10000, custos: [{ tipo: "imposto", valor_centavos: 600 }] });
    expect(calcularLucroAtendimento(antes).imposto).toBe(600);
    // sem custo de imposto gravado (clínica sem alíquota no dia) => 0, mesmo que hoje a alíquota exista
    expect(calcularLucroAtendimento(at({ valor_fechado_centavos: 10000 })).imposto).toBe(0);
  });

  it("recebimento parcial: só a taxa do que já entrou; marca taxa parcial", () => {
    const l = calcularLucroAtendimento(
      at({
        valor_fechado_centavos: 35000,
        recebimentos: [{ valor_centavos: 10500, taxa_valor_centavos: 0, recebido_em: "2026-10-01" }],
      }),
    );
    expect(l.recebido).toBe(10500);
    expect(l.aReceber).toBe(24500);
    expect(l.taxaParcial).toBe(true);
    expect(l.lucro).toBe(35000);
  });

  it("comissão 0 (dona atendendo) e custos manuais de taxa/outro", () => {
    const l = calcularLucroAtendimento(
      at({
        valor_fechado_centavos: 25000,
        custos: [
          { tipo: "insumo", valor_centavos: 4500 },
          { tipo: "taxa", valor_centavos: 300 },
          { tipo: "outro", valor_centavos: 1000 },
        ],
        recebimentos: [{ valor_centavos: 25000, taxa_valor_centavos: 498, recebido_em: "2026-10-02" }],
      }),
    );
    expect(l.comissao).toBe(0);
    expect(l.taxasRecebimentos).toBe(498);
    expect(l.taxasManuais).toBe(300);
    expect(l.taxas).toBe(798);
    expect(l.outros).toBe(1000);
    expect(l.lucro).toBe(25000 - 4500 - 798 - 1000);
  });

  it("pagamento a mais não gera 'a receber' negativo", () => {
    const l = calcularLucroAtendimento(
      at({
        valor_fechado_centavos: 1000,
        recebimentos: [{ valor_centavos: 1500, taxa_valor_centavos: 0, recebido_em: "2026-10-01" }],
      }),
    );
    expect(l.aReceber).toBe(0);
  });

  it("duração e margem", () => {
    expect(duracaoMinutos("2026-10-01T13:00:00Z", "2026-10-01T13:45:00Z")).toBe(45);
    expect(duracaoMinutos("2026-10-01T13:00:00Z", "2026-10-01T12:00:00Z")).toBe(0);
    expect(margemBp(2500, 10000)).toBe(2500);
    expect(margemBp(1, 3)).toBe(3333);
    expect(margemBp(-1, 3)).toBe(-3333);
    expect(margemBp(10, 0)).toBeNull();
  });

  it("rateio estimado pela capacidade: fixos ÷ capacidade × minutos", () => {
    // R$ 9.000 de fixos, capacidade 9.000 min => R$ 1,00 por minuto
    expect(rateioPorCapacidade(900000, 60, 9000)).toBe(6000);
    expect(rateioPorCapacidade(900000, 60, null)).toBeNull();
    const l = calcularLucroAtendimento(at({ minutos: 45 }), { custosFixos: 900000, capacidadeMinutos: 9000 });
    expect(l.rateioEstimado).toBe(4500);
    // o lucro principal NÃO desconta a estimativa
    expect(l.lucro).toBe(10000);
  });
});

describe("competência do mês", () => {
  it("mês sem atendimento: lucro = −custos fixos", () => {
    const r = calcularCompetencia({
      atendimentos: [],
      despesas: [{ valor_centavos: 350000 }, { valor_centavos: 45000 }],
    });
    expect(r.receita).toBe(0);
    expect(r.custosFixos).toBe(395000);
    expect(r.lucro).toBe(-395000);
    expect(r.margemBp).toBeNull();
    expect(r.custoFixoPorHora).toBeNull();
  });

  it("separa as contas do mês ainda não pagas", () => {
    const r = calcularCompetencia({
      atendimentos: [],
      despesas: [
        { valor_centavos: 350000, pago_em: "2026-10-05" },
        { valor_centavos: 60000, pago_em: null },
        { valor_centavos: 15000 },
      ],
    });
    expect(r.fixosEmAberto).toBe(75000);
    expect(r.custosFixos).toBe(425000);
  });

  it("lucro do mês (exato) = soma dos lucros antes dos fixos − custos fixos", () => {
    const lista = [
      at({
        id: "x1",
        inicio: "2026-10-01T12:00:00Z",
        minutos: 60,
        valor_fechado_centavos: 18000,
        custos: [{ tipo: "imposto", valor_centavos: 1080 }],
      }),
      at({
        id: "x2",
        inicio: "2026-10-02T12:00:00Z",
        minutos: 45,
        valor_fechado_centavos: 120000,
        custos: [{ tipo: "imposto", valor_centavos: 7200 }],
      }),
      at({
        id: "x3",
        inicio: "2026-10-03T12:00:00Z",
        minutos: 30,
        valor_fechado_centavos: 12000,
        custos: [{ tipo: "imposto", valor_centavos: 720 }],
      }),
    ];
    const r = calcularCompetencia({ atendimentos: lista, despesas: [{ valor_centavos: 100001 }] });
    expect(r.minutos).toBe(135);
    expect(r.imposto).toBe(1080 + 7200 + 720);
    expect(r.lucroAntesFixos).toBe(r.porAtendimento.reduce((s, l) => s + l.lucro, 0));
    expect(r.lucro).toBe(r.lucroAntesFixos - 100001);
    expect(r.lucro).toBe(r.receita - r.custosDiretos - r.custosFixos);
    // sem horário configurado: nada de rateio
    expect(r.porAtendimento.every((l) => l.rateioEstimado === null)).toBe(true);
    expect(r.capacidadeMinutos).toBeNull();
  });

  it("com capacidade: estimativa por atendimento, custo da hora de agenda e ocupação", () => {
    const lista = [at({ minutos: 60 }), at({ minutos: 30 })];
    // 20 dias × 8h × 2 profissionais = 19.200 min
    const r = calcularCompetencia({
      atendimentos: lista,
      despesas: [{ valor_centavos: 960000 }],
      capacidadeMinutos: 19200,
    });
    expect(r.porAtendimento.map((l) => l.rateioEstimado)).toEqual([3000, 1500]);
    expect(r.custoFixoPorHora).toBe(3000); // R$ 30 por hora de agenda
    expect(r.ocupacaoBp).toBe(dividirHalfUp(90 * 10000, 19200));
    // estimativa não muda o lucro do mês
    expect(r.lucro).toBe(20000 - 960000);
  });
});

describe("caixa e a receber", () => {
  it("entradas − taxas − despesas pagas; separa adiantamentos e avulsos", () => {
    const c = calcularCaixa({
      recebimentos: [
        { valor_centavos: 120000, taxa_valor_centavos: 9588, forma: "credito", status_atendimento: "realizado" },
        { valor_centavos: 25000, taxa_valor_centavos: 498, forma: "debito", status_atendimento: "realizado" },
        { valor_centavos: 3600, taxa_valor_centavos: 0, forma: "pix", status_atendimento: "confirmado" },
        { valor_centavos: 8900, taxa_valor_centavos: 177, forma: "debito", status_atendimento: null },
      ],
      despesasPagas: [{ valor_centavos: 350000 }],
    });
    expect(c.entradas).toBe(157500);
    expect(c.taxas).toBe(10263);
    expect(c.liquido).toBe(147237);
    expect(c.saidas).toBe(350000);
    expect(c.saldo).toBe(147237 - 350000);
    expect(c.adiantamentos).toBe(3600);
    expect(c.avulsos).toBe(8900);
    expect(c.porForma.debito).toEqual({ quantidade: 2, bruto: 33900, taxas: 675, liquido: 33225 });
  });

  it("a receber ignora pagamentos a mais", () => {
    expect(
      calcularAReceber([
        { valor_fechado_centavos: 35000, recebido_centavos: 10500 },
        { valor_fechado_centavos: 1000, recebido_centavos: 1500 },
        { valor_fechado_centavos: 2000, recebido_centavos: 2000 },
      ]),
    ).toEqual({ total: 24500, quantidade: 1, doMes: 0, quantidadeDoMes: 0 });
  });

  it("a receber: total (qualquer mês) e parte do mês vêm da MESMA conta", () => {
    const r = calcularAReceber(
      [
        { valor_fechado_centavos: 30000, recebido_centavos: 0, inicio: "2026-09-10T13:00:00Z" },
        { valor_fechado_centavos: 20000, recebido_centavos: 5000, inicio: "2026-10-10T13:00:00Z" },
        { valor_fechado_centavos: 10000, recebido_centavos: 10000, inicio: "2026-10-11T13:00:00Z" },
      ],
      "2026-10",
    );
    expect(r).toEqual({ total: 45000, quantidade: 2, doMes: 15000, quantidadeDoMes: 1 });
  });

  it("caixa: compras de insumo e comissões pagas saem do caixa (Plano A), separadas das contas", () => {
    const c = calcularCaixa({
      recebimentos: [{ valor_centavos: 100000, taxa_valor_centavos: 0, forma: "pix", status_atendimento: "realizado" }],
      despesasPagas: [{ valor_centavos: 30000 }],
      saidasCaixa: [
        { tipo: "compra_insumo", valor_centavos: 20000 },
        { tipo: "pagamento_comissao", valor_centavos: 15000 },
        { tipo: "outro_nao_lucro", valor_centavos: 1000 },
      ],
    });
    expect(c).toMatchObject({
      saidasContas: 30000,
      comprasInsumos: 20000,
      comissoesPagas: 15000,
      outrasSaidas: 1000,
      saidas: 66000,
      saldo: 34000,
    });
  });

  it("comissões: gerada x paga por profissional", () => {
    const r = resumirComissoes(
      [
        { membroId: "m1", nome: "Camila", valor_centavos: 30000 },
        { membroId: "m1", nome: "Camila", valor_centavos: 12000 },
        { membroId: "m2", nome: "Bia", valor_centavos: 5000 },
      ],
      [{ membroId: "m1", nome: "Camila", valor_centavos: 20000 }],
    );
    expect(r).toEqual([
      { membroId: "m1", nome: "Camila", gerada: 42000, paga: 20000, saldo: 22000 },
      { membroId: "m2", nome: "Bia", gerada: 5000, paga: 0, saldo: 5000 },
    ]);
  });
});

describe("rankings e série", () => {
  it("agrupa por procedimento ordenando por lucro", () => {
    const lista = [
      at({ procedimento: { id: "p1", nome: "Limpeza" }, valor_fechado_centavos: 18000 }),
      at({ procedimento: { id: "p2", nome: "Toxina" }, valor_fechado_centavos: 120000 }),
      at({ procedimento: { id: "p1", nome: "Limpeza" }, valor_fechado_centavos: 18000 }),
    ];
    const r = calcularCompetencia({ atendimentos: lista, despesas: [] });
    const rk = rankingPor(lista, r.porAtendimento, "procedimento");
    expect(rk.map((x) => [x.nome, x.quantidade, x.lucro])).toEqual([
      ["Toxina", 1, 120000],
      ["Limpeza", 2, 36000],
    ]);
  });

  it("mês do atendimento segue o fuso de SP", () => {
    // 01/11 01:00 UTC = 31/10 22:00 em SP
    expect(mesDoInstante("2026-11-01T01:00:00Z")).toBe("2026-10");
  });

  it("série mensal separa faturamento, lucro e caixa por mês", () => {
    const s = montarSerieMensal({
      meses: ["2026-09", "2026-10"],
      atendimentos: [at({ inicio: "2026-09-10T13:00:00Z", valor_fechado_centavos: 10000 })],
      despesas: [{ valor_centavos: 3000, competencia: "2026-09-01" }],
      recebimentos: [
        {
          valor_centavos: 10000,
          taxa_valor_centavos: 100,
          forma: "debito",
          status_atendimento: "realizado",
          recebido_em: "2026-10-01",
        },
      ],
      despesasPagas: [{ valor_centavos: 3000, pago_em: "2026-09-30" }],
    });
    expect(s).toEqual([
      { mes: "2026-09", faturamento: 10000, lucro: 7000, caixa: -3000 },
      { mes: "2026-10", faturamento: 0, lucro: 0, caixa: 9900 },
    ]);
  });
});

describe("meses", () => {
  it("valida, soma e lista meses", () => {
    expect(mesValido("2026-10")).toBe(true);
    expect(mesValido("2026-13")).toBe(false);
    expect(lerMes("lixo", new Date("2026-10-20T12:00:00Z"))).toBe("2026-10");
    expect(somarMeses("2026-01", -1)).toBe("2025-12");
    expect(ultimosMeses("2026-02", 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
  });

  it("limites do mês em SP", () => {
    const l = limitesDoMes("2026-10");
    expect(l.primeiroDia).toBe("2026-10-01");
    expect(l.proximoPrimeiroDia).toBe("2026-11-01");
    expect(l.inicio).toBe("2026-10-01T03:00:00.000Z");
    expect(l.fim).toBe("2026-11-01T03:00:00.000Z");
  });
});

// Provas de conceito da revisão, agora como testes permanentes.
describe("revisão: fuso e valores extremos", () => {
  it("23h30 de 31/10 em SP pertence a outubro", () => {
    const inicio = "2026-11-01T02:30:00.000Z"; // 31/10 23:30 em São Paulo
    expect(mesDoInstante(inicio)).toBe("2026-10");
    const out = limitesDoMes("2026-10");
    expect(inicio >= out.inicio && inicio < out.fim).toBe(true);
  });
  it("valores enormes não derrubam o financeiro (margem calculada sem estourar o inteiro seguro)", () => {
    const valor = 99_999_999_999_999;
    expect(margemBp(valor, valor)).toBe(10000);
    expect(margemBp(-valor, valor)).toBe(-10000);
    expect(() =>
      calcularCompetencia({
        atendimentos: Array.from({ length: 3 }, () => at({ valor_fechado_centavos: 1_000_000_000 })),
        despesas: [],
      }),
    ).not.toThrow();
  });
});
