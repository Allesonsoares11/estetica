import { describe, expect, it } from "vitest";
import { BOM, bpCSV, celulaCSV, centavosCSV, dataCSV, dataHoraCSV, gerarCSV, nomeArquivo } from "./csv";

describe("csv", () => {
  it("dinheiro em centavos", () => {
    expect(centavosCSV(123456)).toBe("1234,56");
    expect(centavosCSV(5)).toBe("0,05");
    expect(centavosCSV(-1000)).toBe("-10,00");
    expect(centavosCSV(null)).toBe("");
    expect(bpCSV(499)).toBe("4,99");
  });

  it("datas", () => {
    expect(dataCSV("2026-10-20")).toBe("20/10/2026");
    expect(dataCSV(null)).toBe("");
    expect(dataHoraCSV("2026-10-21T17:30:00Z")).toBe("21/10/2026 14:30");
  });

  it("escapa separador, aspas e quebras de linha", () => {
    expect(celulaCSV("simples")).toBe("simples");
    expect(celulaCSV("a;b")).toBe('"a;b"');
    expect(celulaCSV('disse "oi"')).toBe('"disse ""oi"""');
    expect(celulaCSV("linha1\nlinha2")).toBe('"linha1\nlinha2"');
    expect(celulaCSV(" espaço ")).toBe('" espaço "');
  });

  it("protege contra fórmulas em texto, mas não em números", () => {
    expect(celulaCSV("=SOMA(A1)")).toBe("'=SOMA(A1)");
    expect(celulaCSV("+5511")).toBe("'+5511");
    expect(celulaCSV("@x")).toBe("'@x");
    expect(celulaCSV(-5)).toBe("-5");
  });

  it("booleanos e vazios", () => {
    expect(celulaCSV(true)).toBe("sim");
    expect(celulaCSV(false)).toBe("não");
    expect(celulaCSV(null)).toBe("");
    expect(celulaCSV(undefined)).toBe("");
  });

  it("gera arquivo com BOM, ; e CRLF", () => {
    expect(
      gerarCSV(
        ["nome", "valor"],
        [
          ["Ana", "10,00"],
          ["Bia; Souza", null],
        ],
      ),
    ).toBe(`${BOM}nome;valor\r\nAna;10,00\r\n"Bia; Souza";\r\n`);
  });

  it("nome de arquivo", () => {
    expect(nomeArquivo("pacientes", "Clínica Bela & Cia", "2026-10-20", "csv")).toBe(
      "pacientes-clinica-bela-cia-2026-10-20.csv",
    );
    expect(nomeArquivo("dados", "***", "2026-10-20", "json")).toBe("dados-2026-10-20.json");
  });
});
