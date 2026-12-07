import { describe, expect, it } from "vitest";
import {
  adicionarDias,
  adicionarMeses,
  combinarDataHoraSP,
  dataComDiaDaSemana,
  diaDaSemanaTitulo,
  nomeDoMesTitulo,
  primeiraMaiuscula,
  competencia,
  dataSP,
  diaDaSemana,
  diferencaEmDias,
  formatarData,
  formatarDataHora,
  formatarDataISO,
  formatarHora,
  hojeSP,
  intervaloDoDiaSP,
  intervaloDoMesSP,
  nomeDoMes,
} from "./datas";

describe("datas no fuso de São Paulo", () => {
  it("formata instantes UTC no horário de Brasília", () => {
    const instante = "2026-10-21T02:30:00Z"; // 23:30 do dia 20 em SP
    expect(formatarData(instante)).toBe("20/10/2026");
    expect(formatarHora(instante)).toBe("23:30");
    expect(formatarDataHora(instante)).toBe("20/10/2026 23:30");
    expect(dataSP(instante)).toBe("2026-10-20");
    expect(hojeSP(new Date(instante))).toBe("2026-10-20");
  });

  it("formata coluna date sem deslocar o dia", () => {
    expect(formatarDataISO("2026-10-20")).toBe("20/10/2026");
    expect(formatarDataISO("2026-01-01T00:00:00")).toBe("01/01/2026");
  });

  it("combina data e hora locais em instante", () => {
    expect(combinarDataHoraSP("2026-10-20", "14:30").toISOString()).toBe("2026-10-20T17:30:00.000Z");
    expect(combinarDataHoraSP("2026-01-01").toISOString()).toBe("2026-01-01T03:00:00.000Z");
    // horário de verão de 2018 (UTC-2) também é tratado
    expect(combinarDataHoraSP("2018-12-01", "10:00").toISOString()).toBe("2018-12-01T12:00:00.000Z");
  });

  it("calcula intervalos de dia e mês", () => {
    const dia = intervaloDoDiaSP("2026-10-20");
    expect(dia.inicio.toISOString()).toBe("2026-10-20T03:00:00.000Z");
    expect(dia.fim.toISOString()).toBe("2026-10-21T03:00:00.000Z");
    const mes = intervaloDoMesSP("2026-12");
    expect(mes.inicio.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(mes.fim.toISOString()).toBe("2027-01-01T03:00:00.000Z");
  });

  it("aritmética de datas puras", () => {
    expect(adicionarDias("2026-10-30", 3)).toBe("2026-11-02");
    expect(adicionarDias("2026-03-01", -1)).toBe("2026-02-28");
    expect(adicionarMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(adicionarMeses("2026-11-15", 2)).toBe("2027-01-15");
    expect(diferencaEmDias("2026-10-01", "2026-10-31")).toBe(30);
    expect(competencia("2026-10-20")).toBe("2026-10-01");
  });

  it("nomes em português", () => {
    expect(diaDaSemana("2026-10-20")).toBe("terça-feira");
    expect(nomeDoMes("2026-03")).toBe("março de 2026");
  });
});

describe("textos de data para títulos", () => {
  it("só a primeira letra maiúscula, sem espaço antes da vírgula", () => {
    expect(dataComDiaDaSemana("2026-10-22")).toBe("Quinta-feira, 22/10/2026");
    expect(diaDaSemanaTitulo("2026-10-24")).toBe("Sábado");
    expect(nomeDoMesTitulo("2026-10")).toBe("Outubro de 2026");
    expect(primeiraMaiuscula("")).toBe("");
  });
});
