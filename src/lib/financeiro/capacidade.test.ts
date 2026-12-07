import { describe, expect, it } from "vitest";
import {
  capacidadeDoMes,
  diaDaSemanaNumero,
  expedienteDoDia,
  foraDoExpediente,
  horarioDoFormulario,
  lerHorario,
  minutosAbertosNoDia,
  type HorarioFuncionamento,
} from "./capacidade";

// Segunda a sexta 09:00–19:00 (600 min) e sábado 09:00–13:00 (240 min)
const HORARIO: HorarioFuncionamento = [
  ...[1, 2, 3, 4, 5].map((dia) => ({ dia, abre: "09:00", fecha: "19:00" })),
  { dia: 6, abre: "09:00", fecha: "13:00" },
];

describe("horário de funcionamento", () => {
  it("valida o JSON do banco", () => {
    expect(lerHorario(HORARIO)).toEqual(HORARIO);
    expect(lerHorario(null)).toBeNull();
    expect(lerHorario([])).toBeNull();
    expect(lerHorario([{ dia: 7, abre: "09:00", fecha: "18:00" }])).toBeNull();
    expect(lerHorario([{ dia: 1, abre: "18:00", fecha: "09:00" }])).toBeNull();
    expect(lerHorario([{ dia: 1, abre: "9h", fecha: "18:00" }])).toBeNull();
  });

  it("dia da semana e minutos abertos", () => {
    expect(diaDaSemanaNumero("2026-10-20")).toBe(2); // terça
    expect(minutosAbertosNoDia("2026-10-20", HORARIO)).toBe(600);
    expect(minutosAbertosNoDia("2026-10-24", HORARIO)).toBe(240); // sábado
    expect(minutosAbertosNoDia("2026-10-25", HORARIO)).toBe(0); // domingo
  });

  it("capacidade do mês = minutos abertos × profissionais", () => {
    // outubro/2026: 22 dias úteis (seg–sex) e 5 sábados
    const minutosMes = 22 * 600 + 5 * 240;
    expect(capacidadeDoMes("2026-10", HORARIO, 1)).toBe(minutosMes);
    expect(capacidadeDoMes("2026-10", HORARIO, 3)).toBe(minutosMes * 3);
    expect(capacidadeDoMes("2026-10", null, 3)).toBeNull();
    expect(capacidadeDoMes("2026-10", HORARIO, 0)).toBeNull();
  });

  it("aviso de agendamento fora do expediente", () => {
    expect(foraDoExpediente("2026-10-20", "09:00", 60, HORARIO)).toBe(false);
    expect(foraDoExpediente("2026-10-20", "18:30", 60, HORARIO)).toBe(true); // passa das 19h
    expect(foraDoExpediente("2026-10-20", "08:30", 30, HORARIO)).toBe(true);
    expect(foraDoExpediente("2026-10-25", "10:00", 60, HORARIO)).toBe(true); // domingo fechado
    expect(foraDoExpediente("2026-10-25", "10:00", 60, null)).toBeNull();
    expect(expedienteDoDia("2026-10-24", HORARIO)).toBe("09:00 às 13:00");
    expect(expedienteDoDia("2026-10-25", HORARIO)).toBe("fechado");
  });
});

describe("horário vindo do formulário", () => {
  it("lê os dias marcados e valida as horas", () => {
    const campos: Record<string, string> = {
      dia_1_aberto: "on",
      dia_1_abre: "09:00",
      dia_1_fecha: "18:00",
      dia_2_abre: "09:00", // terça sem marcar "aberto": ignorada
    };
    expect(horarioDoFormulario((c) => campos[c] ?? null)).toEqual({
      ok: true,
      horario: [{ dia: 1, abre: "09:00", fecha: "18:00" }],
    });
    expect(horarioDoFormulario(() => null)).toEqual({ ok: true, horario: null });
    expect(
      horarioDoFormulario((c) => ({ dia_3_aberto: "on", dia_3_abre: "18:00", dia_3_fecha: "09:00" })[c] ?? null).ok,
    ).toBe(false);
  });
});
