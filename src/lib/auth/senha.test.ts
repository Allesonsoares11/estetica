import { describe, expect, it } from "vitest";
import { HASH_FICTICIO, gerarHashSenha, verificarSenha } from "./senha";

describe("senha (scrypt)", () => {
  it("gera hash no formato com parâmetros e sal próprios", async () => {
    const a = await gerarHashSenha("Demo@1234");
    const b = await gerarHashSenha("Demo@1234");
    expect(a).toMatch(/^scrypt\$32768\$8\$3\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(a).not.toBe(b); // sal aleatório por usuária
  });

  it("confere a senha certa e recusa a errada", async () => {
    const hash = await gerarHashSenha("Demo@1234");
    expect(await verificarSenha("Demo@1234", hash)).toBe(true);
    expect(await verificarSenha("demo@1234", hash)).toBe(false);
    expect(await verificarSenha("", hash)).toBe(false);
  });

  it("recusa hash ausente, malformado ou fictício", async () => {
    expect(await verificarSenha("x", null)).toBe(false);
    expect(await verificarSenha("x", "")).toBe(false);
    expect(await verificarSenha("x", "bcrypt$abc")).toBe(false);
    expect(await verificarSenha("x", "scrypt$99999999$8$1$AAAA$AAAA")).toBe(false);
    expect(await verificarSenha("Demo@1234", HASH_FICTICIO)).toBe(false);
  });
});
