import { describe, expect, it } from "vitest";
import { combinarDataHoraSP } from "@/lib/datas";
import {
  calcularFim,
  dataValida,
  diasDaSemana,
  encontrarConflitos,
  estaPendente,
  exigeMotivo,
  horaValida,
  jaComecou,
  podeForcarEncaixe,
  podeMudarStatus,
  resumirRecebimentos,
  somarMinutosHora,
  transicoesPermitidas,
  validarValorRecebimento,
  valorValido,
  VALOR_MAXIMO_CENTAVOS,
  type AtendimentoAgenda,
} from "./regras";

describe("calcularFim", () => {
  it("soma a duração ao início (fuso de SP)", () => {
    const inicio = combinarDataHoraSP("2026-10-20", "14:30");
    expect(inicio.toISOString()).toBe("2026-10-20T17:30:00.000Z");
    expect(calcularFim(inicio, 45).toISOString()).toBe("2026-10-20T18:15:00.000Z");
  });
  it("rejeita duração inválida", () => {
    expect(() => calcularFim(new Date(), 0)).toThrow();
    expect(() => calcularFim(new Date(), 1.5)).toThrow();
  });
});

describe("somarMinutosHora", () => {
  it("calcula o fim previsto", () => {
    expect(somarMinutosHora("14:30", 45)).toBe("15:15");
    expect(somarMinutosHora("09:00", 60)).toBe("10:00");
    expect(somarMinutosHora("23:30", 60)).toBe("00:30 (+1 dia)");
  });
  it("retorna null para entrada inválida", () => {
    expect(somarMinutosHora("", 30)).toBeNull();
    expect(somarMinutosHora("10:00", 0)).toBeNull();
  });
});

describe("encontrarConflitos", () => {
  const ag = (id: string, ini: string, fim: string, extra: Partial<AtendimentoAgenda> = {}): AtendimentoAgenda => ({
    id,
    profissional_id: "camila",
    inicio: combinarDataHoraSP("2026-10-20", ini).toISOString(),
    fim: combinarDataHoraSP("2026-10-20", fim).toISOString(),
    status: "agendado",
    ...extra,
  });
  const existentes = [
    ag("a", "09:00", "10:00"),
    ag("b", "10:00", "11:00", { status: "cancelado" }),
    ag("c", "11:00", "12:00", { profissional_id: "mariana" }),
    ag("d", "14:00", "15:00", { status: "faltou" }),
    ag("e", "15:00", "16:00", { status: "realizado" }),
  ];
  const proposto = (ini: string, fim: string, ignorarId?: string) => ({
    profissionalId: "camila",
    inicio: combinarDataHoraSP("2026-10-20", ini),
    fim: combinarDataHoraSP("2026-10-20", fim),
    ignorarId,
  });

  it("detecta sobreposição do mesmo profissional", () => {
    expect(encontrarConflitos(proposto("09:30", "10:30"), existentes).map((a) => a.id)).toEqual(["a"]);
    expect(encontrarConflitos(proposto("15:59", "17:00"), existentes).map((a) => a.id)).toEqual(["e"]);
  });
  it("horários encostados não conflitam", () => {
    expect(encontrarConflitos(proposto("10:00", "11:00"), existentes)).toEqual([]);
    expect(encontrarConflitos(proposto("08:00", "09:00"), existentes)).toEqual([]);
  });
  it("ignora cancelados, faltas, outro profissional e o próprio atendimento (reagendar)", () => {
    expect(encontrarConflitos(proposto("10:15", "10:45"), existentes)).toEqual([]);
    expect(encontrarConflitos(proposto("11:00", "12:00"), existentes)).toEqual([]);
    expect(encontrarConflitos(proposto("14:00", "15:00"), existentes)).toEqual([]);
    expect(encontrarConflitos(proposto("09:00", "10:00", "a"), existentes)).toEqual([]);
  });
  it("só a dona pode forçar encaixe", () => {
    expect(podeForcarEncaixe("dona")).toBe(true);
    expect(podeForcarEncaixe("recepcao")).toBe(false);
    expect(podeForcarEncaixe("profissional")).toBe(false);
  });
});

describe("transições de status", () => {
  it("fluxo normal", () => {
    expect(transicoesPermitidas("agendado", "recepcao")).toEqual(["confirmado", "realizado", "faltou", "cancelado"]);
    expect(transicoesPermitidas("confirmado", "recepcao")).toEqual(["realizado", "faltou", "cancelado"]);
    expect(podeMudarStatus("confirmado", "agendado", "dona")).toBe(false);
  });
  it("status finais só podem ser desfeitos pela dona", () => {
    expect(transicoesPermitidas("realizado", "recepcao")).toEqual([]);
    expect(transicoesPermitidas("realizado", "dona")).toEqual(["confirmado"]);
    expect(transicoesPermitidas("faltou", "dona")).toEqual(["confirmado"]);
    expect(transicoesPermitidas("cancelado", "dona")).toEqual(["agendado"]);
    expect(podeMudarStatus("cancelado", "agendado", "profissional")).toBe(false);
    expect(podeMudarStatus("realizado", "cancelado", "dona")).toBe(false);
  });
  it("profissional só confirma, realiza ou marca falta (não cancela, não desfaz)", () => {
    expect(transicoesPermitidas("agendado", "profissional")).toEqual(["confirmado", "realizado", "faltou"]);
    expect(transicoesPermitidas("confirmado", "profissional")).toEqual(["realizado", "faltou"]);
    expect(transicoesPermitidas("realizado", "profissional")).toEqual([]);
    expect(podeMudarStatus("agendado", "cancelado", "profissional")).toBe(false);
  });
  it("realizado só depois que o horário começou (corrige 'realizado no futuro')", () => {
    const agora = new Date("2026-10-20T15:00:00.000Z");
    const futuro = { inicio: "2026-10-20T16:00:00.000Z", agora };
    const passado = { inicio: "2026-10-20T14:59:00.000Z", agora };
    expect(transicoesPermitidas("agendado", "dona", futuro)).toEqual(["confirmado", "cancelado"]);
    expect(transicoesPermitidas("agendado", "dona", passado)).toContain("realizado");
    expect(podeMudarStatus("confirmado", "realizado", "recepcao", futuro)).toBe(false);
    expect(jaComecou("2026-10-20T15:00:00.000Z", agora)).toBe(true);
  });
  it("cancelar exige motivo", () => {
    expect(exigeMotivo("cancelado")).toBe(true);
    expect(exigeMotivo("faltou")).toBe(false);
  });
});

describe("estaPendente", () => {
  const agora = new Date("2026-10-20T15:00:00.000Z");
  it("horário passou e segue em aberto", () => {
    expect(estaPendente({ status: "agendado", fim: "2026-10-20T14:00:00.000Z" }, agora)).toBe(true);
    expect(estaPendente({ status: "confirmado", fim: "2026-10-20T15:00:00.000Z" }, agora)).toBe(true);
  });
  it("não é pendência se ainda não terminou ou já foi resolvido", () => {
    expect(estaPendente({ status: "agendado", fim: "2026-10-20T16:00:00.000Z" }, agora)).toBe(false);
    expect(estaPendente({ status: "realizado", fim: "2026-10-20T14:00:00.000Z" }, agora)).toBe(false);
    expect(estaPendente({ status: "cancelado", fim: "2026-10-20T14:00:00.000Z" }, agora)).toBe(false);
  });
});

describe("resumirRecebimentos", () => {
  it("recebido parcial", () => {
    expect(resumirRecebimentos(35000, [{ valor_centavos: 10000 }, { valor_centavos: 5000 }])).toEqual({
      valorFechado: 35000,
      recebido: 15000,
      falta: 20000,
      excedente: 0,
      quitado: false,
    });
  });
  it("quitado e excedente", () => {
    expect(resumirRecebimentos(18000, [{ valor_centavos: 18000 }]).quitado).toBe(true);
    const r = resumirRecebimentos(18000, [{ valor_centavos: 20000 }]);
    expect(r.falta).toBe(0);
    expect(r.excedente).toBe(2000);
  });
  it("sem recebimentos", () => {
    expect(resumirRecebimentos(15000, [])).toMatchObject({ recebido: 0, falta: 15000, quitado: false });
  });
  it("cancelado/faltou não gera falta receber", () => {
    expect(resumirRecebimentos(15000, [], "cancelado").falta).toBe(0);
    expect(resumirRecebimentos(15000, [{ valor_centavos: 5000 }], "faltou")).toMatchObject({
      falta: 0,
      recebido: 5000,
    });
  });
});

describe("validarValorRecebimento", () => {
  it("bloqueia valor acima do que falta (inclusive cancelado/faltou, que não têm nada a receber)", () => {
    expect(validarValorRecebimento(5000, { falta: 5000 })).toEqual({ ok: true });
    expect(validarValorRecebimento(5001, { falta: 5000 }).ok).toBe(false);
    expect(validarValorRecebimento(100, resumirRecebimentos(15000, [], "cancelado")).ok).toBe(false);
  });
  it("valor precisa ser positivo e até o teto do banco (R$ 10 milhões)", () => {
    expect(validarValorRecebimento(0, { falta: 5000 }).ok).toBe(false);
    expect(valorValido(VALOR_MAXIMO_CENTAVOS)).toBe(true);
    expect(valorValido(VALOR_MAXIMO_CENTAVOS + 1)).toBe(false);
    expect(valorValido(99_999_999_999_999)).toBe(false);
    expect(valorValido(1.5)).toBe(false);
  });
});

describe("datas da agenda", () => {
  it("semana de segunda a domingo", () => {
    // 2026-10-20 é terça-feira
    expect(diasDaSemana("2026-10-20")).toEqual([
      "2026-10-19",
      "2026-10-20",
      "2026-10-21",
      "2026-10-22",
      "2026-10-23",
      "2026-10-24",
      "2026-10-25",
    ]);
    // domingo pertence à semana que começou na segunda anterior
    expect(diasDaSemana("2026-10-25")[0]).toBe("2026-10-19");
    // virada de mês
    expect(diasDaSemana("2026-11-01")).toContain("2026-10-26");
  });
  it("valida data e hora", () => {
    expect(dataValida("2026-10-20")).toBe(true);
    expect(dataValida("2026-02-30")).toBe(false);
    expect(dataValida("20/10/2026")).toBe(false);
    expect(horaValida("09:05")).toBe(true);
    expect(horaValida("24:00")).toBe(false);
    expect(horaValida("9:00")).toBe(false);
  });
});
