import { describe, expect, it } from "vitest";
import {
  EXEMPLO_PREVIA,
  MODELOS_PADRAO,
  placeholdersDesconhecidos,
  preencherMensagem,
  valoresDoLembrete,
} from "./mensagem";

const completos = {
  nome: "Ana",
  procedimento: "Limpeza de pele",
  data: "21/10/2026",
  hora: "14:30",
  clinica: "Clínica Bela",
};

describe("preencherMensagem", () => {
  it("preenche todos os placeholders", () => {
    expect(preencherMensagem(MODELOS_PADRAO.confirmacao, completos)).toBe(
      "Olá, Ana! Passando para confirmar seu horário de Limpeza de pele em 21/10/2026 às 14:30, na Clínica Bela. Podemos confirmar?",
    );
  });

  it("repete o mesmo placeholder várias vezes", () => {
    expect(preencherMensagem("{nome}, {nome}!", { nome: "Bia" })).toBe("Bia, Bia!");
  });

  it("aceita maiúsculas, acentos e espaços dentro das chaves", () => {
    expect(preencherMensagem("Oi {Nome}, aqui é a { CLÍNICA }", completos)).toBe("Oi Ana, aqui é a Clínica Bela");
  });

  it("placeholder conhecido sem valor vira texto neutro, nunca chaves", () => {
    const texto = preencherMensagem(MODELOS_PADRAO.confirmacao, { nome: "Ana", clinica: "Clínica Bela" });
    expect(texto).not.toMatch(/[{}]/);
    expect(texto).toBe(
      "Olá, Ana! Passando para confirmar seu horário de procedimento em a data combinada às o horário combinado, na Clínica Bela. Podemos confirmar?",
    );
  });

  it("nome ausente não deixa vírgula sobrando", () => {
    expect(preencherMensagem("Olá, {nome}! Tudo bem?", {})).toBe("Olá! Tudo bem?");
    expect(preencherMensagem("Oi {nome} , tudo bem?", { nome: "  " })).toBe("Oi, tudo bem?");
  });

  it("clínica ausente usa 'nossa clínica'", () => {
    expect(preencherMensagem("Aqui é da {clinica}.", { clinica: null })).toBe("Aqui é da nossa clínica.");
  });

  it("placeholders extras/desconhecidos ficam como estão", () => {
    expect(preencherMensagem("Oi {nome}, seu cupom {cupom}", { nome: "Ana" })).toBe("Oi Ana, seu cupom {cupom}");
  });

  it("valores extras não usados são ignorados", () => {
    expect(preencherMensagem("Oi {nome}", { nome: "Ana", hora: "10:00" })).toBe("Oi Ana");
  });

  it("modelo sem placeholders volta igual (só aparando espaços)", () => {
    expect(preencherMensagem("  Bom dia!  ", completos)).toBe("Bom dia!");
  });

  it("preserva quebras de linha", () => {
    expect(preencherMensagem("Oi {nome}!\nAté logo.", { nome: "Ana" })).toBe("Oi Ana!\nAté logo.");
  });

  it("chaves soltas ou vazias não quebram", () => {
    expect(preencherMensagem("Oi {nome} {} { e }", { nome: "Ana" })).toBe("Oi Ana {} { e }");
  });
});

describe("placeholdersDesconhecidos", () => {
  it("lista só os desconhecidos, sem repetir", () => {
    expect(placeholdersDesconhecidos("Oi {nome} {nme} {nme} {Clínica} {valor}")).toEqual(["{nme}", "{valor}"]);
  });
  it("modelos padrão não têm desconhecidos", () => {
    for (const texto of Object.values(MODELOS_PADRAO)) expect(placeholdersDesconhecidos(texto)).toEqual([]);
  });
});

describe("valoresDoLembrete", () => {
  it("usa primeiro nome e data/hora no fuso de São Paulo", () => {
    expect(
      valoresDoLembrete({
        nomePaciente: "Maria Clara Souza",
        nomeClinica: "Clínica Bela",
        procedimento: "Peeling",
        // 02:30 UTC do dia 21 = 23:30 do dia 20 em São Paulo
        inicioAtendimento: "2026-10-21T02:30:00.000Z",
      }),
    ).toEqual({ nome: "Maria", procedimento: "Peeling", data: "20/10/2026", hora: "23:30", clinica: "Clínica Bela" });
  });

  it("sem atendimento: data, hora e procedimento ficam vazios", () => {
    const v = valoresDoLembrete({ nomePaciente: "Ana", nomeClinica: "X" });
    expect(v.data).toBeNull();
    expect(v.hora).toBeNull();
    expect(v.procedimento).toBeNull();
  });

  it("exemplo da pré-visualização gera 21/10/2026 14:30", () => {
    const v = valoresDoLembrete({ ...EXEMPLO_PREVIA, nomeClinica: "X" });
    expect(v.data).toBe("21/10/2026");
    expect(v.hora).toBe("14:30");
  });
});
