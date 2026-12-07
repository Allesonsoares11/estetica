import { describe, expect, it } from "vitest";
import {
  formatarTelefone,
  linkWhatsApp,
  normalizarTelefoneBR,
  preencherModelo,
  primeiroNome,
  telefoneParaBanco,
} from "./whatsapp";

describe("normalizarTelefoneBR", () => {
  it.each([
    ["11987654321", "5511987654321"],
    ["(11) 98765-4321", "5511987654321"],
    ["+55 11 98765-4321", "5511987654321"],
    ["5511987654321", "5511987654321"],
    ["011987654321", "5511987654321"],
    ["1134567890", "551134567890"],
    ["(21) 3456-7890", "552134567890"],
  ])("%s -> %s", (entrada, esperado) => {
    expect(normalizarTelefoneBR(entrada)).toBe(esperado);
  });

  it.each(["", null, undefined, "12345", "1187654321123", "0187654321", "11887654321"])("inválido: %s", (entrada) => {
    expect(normalizarTelefoneBR(entrada)).toBeNull();
  });

  it("formato para gravar no banco", () => {
    expect(telefoneParaBanco("+55 (11) 98765-4321")).toBe("11987654321");
    expect(telefoneParaBanco("abc")).toBeNull();
  });
});

describe("linkWhatsApp", () => {
  it("monta link com texto codificado", () => {
    expect(linkWhatsApp("(11) 98765-4321", "Olá, Ana! Tudo bem? 20/10 às 14h & mais")).toBe(
      "https://wa.me/5511987654321?text=Ol%C3%A1%2C%20Ana!%20Tudo%20bem%3F%2020%2F10%20%C3%A0s%2014h%20%26%20mais",
    );
  });
  it("sem texto e com telefone inválido", () => {
    expect(linkWhatsApp("11987654321")).toBe("https://wa.me/5511987654321");
    expect(linkWhatsApp("123", "oi")).toBeNull();
  });
});

describe("modelos de mensagem", () => {
  it("preenche placeholders e mantém os desconhecidos", () => {
    expect(
      preencherModelo("Oi {nome}, seu {procedimento} é em {data}. {outro}", {
        nome: "Ana",
        procedimento: "Limpeza de pele",
        data: "20/10",
      }),
    ).toBe("Oi Ana, seu Limpeza de pele é em 20/10. {outro}");
  });
  it("formata telefone e primeiro nome", () => {
    expect(formatarTelefone("11987654321")).toBe("(11) 98765-4321");
    expect(formatarTelefone("2134567890")).toBe("(21) 3456-7890");
    expect(primeiroNome("  Ana Paula Souza ")).toBe("Ana");
  });
});
