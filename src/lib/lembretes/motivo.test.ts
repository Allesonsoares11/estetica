import { describe, expect, it } from "vitest";
import {
  agruparPorData,
  agruparPorTipo,
  descreverDia,
  diaMes,
  diasDeAtraso,
  idadeEm,
  motivoLembrete,
  textoAtraso,
} from "./motivo";

const HOJE = "2026-10-20"; // terça-feira

describe("datas em pt-BR", () => {
  it("diaMes", () => {
    expect(diaMes("2026-06-12")).toBe("12/06");
  });

  it("descreverDia", () => {
    expect(descreverDia("2026-10-20", HOJE)).toBe("hoje");
    expect(descreverDia("2026-10-21", HOJE)).toBe("amanhã");
    expect(descreverDia("2026-10-19", HOJE)).toBe("ontem");
    expect(descreverDia("2026-10-22", HOJE)).toBe("quinta-feira (22/10)");
    expect(descreverDia("2026-10-27", HOJE)).toBe("27/10");
    expect(descreverDia("2026-10-10", HOJE)).toBe("10/10");
  });

  it("virada de ano", () => {
    expect(descreverDia("2027-01-01", "2026-12-31")).toBe("amanhã");
  });

  it("atraso", () => {
    expect(diasDeAtraso("2026-10-20", HOJE)).toBe(0);
    expect(diasDeAtraso("2026-10-25", HOJE)).toBe(0);
    expect(diasDeAtraso("2026-10-19", HOJE)).toBe(1);
    expect(textoAtraso("2026-10-19", HOJE)).toBe("Atrasado 1 dia");
    expect(textoAtraso("2026-10-15", HOJE)).toBe("Atrasado 5 dias");
    expect(textoAtraso("2026-10-20", HOJE)).toBeNull();
  });

  it("idade", () => {
    expect(idadeEm("1990-10-20", HOJE)).toBe(36);
    expect(idadeEm("1990-10-21", HOJE)).toBe(35);
    expect(idadeEm("2000-02-29", "2027-02-28")).toBe(26);
  });
});

describe("motivoLembrete", () => {
  it("retorno", () => {
    expect(
      motivoLembrete(
        {
          tipo: "retorno",
          dataPrevista: HOJE,
          procedimento: "Limpeza de pele",
          inicioAtendimento: "2026-06-12T13:00:00Z",
        },
        HOJE,
      ),
    ).toBe("Fez Limpeza de pele em 12/06 — hora do retorno");
  });

  it("confirmação usa dia relativo e hora de São Paulo", () => {
    expect(
      motivoLembrete(
        { tipo: "confirmacao", dataPrevista: HOJE, procedimento: "Peeling", inicioAtendimento: "2026-10-21T17:30:00Z" },
        HOJE,
      ),
    ).toBe("Tem Peeling amanhã às 14:30 — confirme a presença");
  });

  it("feedback", () => {
    expect(
      motivoLembrete(
        { tipo: "feedback", dataPrevista: HOJE, procedimento: "Peeling", inicioAtendimento: "2026-10-17T13:00:00Z" },
        HOJE,
      ),
    ).toBe("Fez Peeling em 17/10 — pergunte como ela está");
  });

  it("aniversário com e sem data de nascimento", () => {
    expect(motivoLembrete({ tipo: "aniversario", dataPrevista: HOJE, dataNascimento: "1990-10-20" }, HOJE)).toBe(
      "Faz 36 anos hoje — mande os parabéns",
    );
    expect(
      motivoLembrete({ tipo: "aniversario", dataPrevista: "2026-10-19", dataNascimento: "1990-10-19" }, HOJE),
    ).toBe("Fez 36 anos ontem — mande os parabéns");
    expect(motivoLembrete({ tipo: "aniversario", dataPrevista: "2026-10-22" }, HOJE)).toBe(
      "Aniversário quinta-feira (22/10) — mande os parabéns",
    );
  });

  it("inativa", () => {
    expect(
      motivoLembrete(
        { tipo: "inativa", dataPrevista: HOJE, procedimento: "Drenagem", inicioAtendimento: "2026-06-12T13:00:00Z" },
        HOJE,
      ),
    ).toBe("Não vem desde 12/06 (Drenagem) — chame de volta");
    expect(motivoLembrete({ tipo: "inativa", dataPrevista: HOJE }, HOJE)).toBe(
      "Faz tempo que não vem — chame de volta",
    );
  });

  it("sem procedimento usa texto genérico", () => {
    expect(
      motivoLembrete({ tipo: "retorno", dataPrevista: HOJE, inicioAtendimento: "2026-06-12T13:00:00Z" }, HOJE),
    ).toBe("Fez um procedimento em 12/06 — hora do retorno");
  });
});

describe("agrupamento", () => {
  const itens = [
    { id: 1, tipo: "retorno" as const, dataPrevista: "2026-10-20", nomePaciente: "Bia" },
    { id: 2, tipo: "retorno" as const, dataPrevista: "2026-10-18", nomePaciente: "Zoe" },
    { id: 3, tipo: "aniversario" as const, dataPrevista: "2026-10-20", nomePaciente: "Ana" },
    { id: 4, tipo: "confirmacao" as const, dataPrevista: "2026-10-20", nomePaciente: "Carla" },
    { id: 5, tipo: "retorno" as const, dataPrevista: "2026-10-20", nomePaciente: "Ana" },
  ];

  it("agrupa por tipo na ordem fixa, atrasados primeiro", () => {
    const grupos = agruparPorTipo(itens);
    expect(grupos.map((g) => g.tipo)).toEqual(["confirmacao", "retorno", "aniversario"]);
    expect(grupos[1].itens.map((i) => i.id)).toEqual([2, 5, 1]);
  });

  it("agrupa por data", () => {
    const grupos = agruparPorData(itens);
    expect(grupos.map((g) => g.data)).toEqual(["2026-10-18", "2026-10-20"]);
    expect(grupos[1].itens.map((i) => i.nomePaciente)).toEqual(["Ana", "Ana", "Bia", "Carla"]);
  });
});
