import { describe, expect, it } from "vitest";
import { diasAteAniversario, idade, rotuloAniversario } from "./aniversario";
import { casaBusca, chaveBusca, filtrarPacientes, normalizarBusca } from "./busca";
import { formatarCPF, mascaraCPF, validarCPF } from "./cpf";
import { detectarSeparador, interpretarCSVPacientes, mapearCabecalho, parseCSV } from "./csv";
import { mascaraTelefone, parseDataBR, validarPaciente } from "./validacao";

describe("validarCPF", () => {
  it("aceita CPFs válidos com e sem máscara", () => {
    expect(validarCPF("529.982.247-25")).toBe(true);
    expect(validarCPF("52998224725")).toBe(true);
    expect(validarCPF("111.444.777-35")).toBe(true);
  });
  it("rejeita dígito verificador errado, tamanho errado e sequências repetidas", () => {
    expect(validarCPF("529.982.247-24")).toBe(false);
    expect(validarCPF("5299822472")).toBe(false);
    expect(validarCPF("111.111.111-11")).toBe(false);
    expect(validarCPF("000.000.000-00")).toBe(false);
    expect(validarCPF("")).toBe(false);
    expect(validarCPF(null)).toBe(false);
  });
  it("formata e mascara", () => {
    expect(formatarCPF("52998224725")).toBe("529.982.247-25");
    expect(mascaraCPF("5299822")).toBe("529.982.2");
    expect(mascaraCPF("529982247251234")).toBe("529.982.247-25");
  });
});

describe("normalizarBusca / filtrarPacientes", () => {
  const lista = [
    { nome: "Márcia da Conceição", telefone: "11987654321", email: null },
    { nome: "Ana Paula Gonçalves", telefone: "21998877665", email: "ana@exemplo.com" },
    { nome: "Joana Ávila", telefone: null, email: null },
  ];

  it("remove acentos, caixa e espaços extras", () => {
    expect(normalizarBusca("  Márcia  da   CONCEIÇÃO ")).toBe("marcia da conceicao");
    expect(normalizarBusca("Ávila")).toBe("avila");
  });
  it("busca por nome sem acento e palavras fora de ordem", () => {
    expect(filtrarPacientes(lista, "marcia").map((p) => p.nome)).toEqual(["Márcia da Conceição"]);
    expect(filtrarPacientes(lista, "conceicao marc").length).toBe(1);
    expect(filtrarPacientes(lista, "AVILA").map((p) => p.nome)).toEqual(["Joana Ávila"]);
    expect(filtrarPacientes(lista, "goncalves").length).toBe(1);
  });
  it("busca por telefone com ou sem máscara e com +55", () => {
    expect(filtrarPacientes(lista, "98765").map((p) => p.nome)).toEqual(["Márcia da Conceição"]);
    expect(filtrarPacientes(lista, "(21) 99887-7665").length).toBe(1);
    expect(filtrarPacientes(lista, "+55 21 99887-7665").length).toBe(1);
  });
  it("termo vazio devolve todas; termo sem correspondência devolve nenhuma", () => {
    expect(filtrarPacientes(lista, "  ").length).toBe(3);
    expect(filtrarPacientes(lista, "zzz").length).toBe(0);
  });
  it("busca por e-mail", () => {
    expect(casaBusca(chaveBusca(lista[1]), "ana@exemplo")).toBe(true);
  });
});

describe("aniversário e idade", () => {
  it("dias até o próximo aniversário", () => {
    expect(diasAteAniversario("1990-10-20", "2026-10-20")).toBe(0);
    expect(diasAteAniversario("1990-10-25", "2026-10-20")).toBe(5);
    expect(diasAteAniversario("1990-10-19", "2026-10-20")).toBe(364);
    expect(diasAteAniversario("1990-01-02", "2026-12-31")).toBe(2);
    expect(diasAteAniversario(null, "2026-10-20")).toBeNull();
  });
  it("29 de fevereiro em ano não bissexto vira 28/02", () => {
    expect(diasAteAniversario("2000-02-29", "2027-02-27")).toBe(1);
    expect(diasAteAniversario("2000-02-29", "2028-02-28")).toBe(1);
  });
  it("idade e rótulo", () => {
    expect(idade("1990-10-21", "2026-10-20")).toBe(35);
    expect(idade("1990-10-20", "2026-10-20")).toBe(36);
    expect(rotuloAniversario(0)).toBe("Aniversário hoje!");
    expect(rotuloAniversario(1)).toBe("Aniversário amanhã");
    expect(rotuloAniversario(5)).toBe("Aniversário em 5 dias");
    expect(rotuloAniversario(8)).toBeNull();
  });
});

describe("validarPaciente", () => {
  const hoje = "2026-10-20";
  it("normaliza telefone, e-mail, CPF e data", () => {
    const r = validarPaciente(
      {
        nome: "  Maria   Silva ",
        telefone: "(11) 98765-4321",
        email: "Maria@Exemplo.com ",
        data_nascimento: "31/12/1990",
        cpf: "529.982.247-25",
        observacoes: " Alergia a lidocaína ",
      },
      hoje,
    );
    expect(r).toEqual({
      ok: true,
      dados: {
        nome: "Maria Silva",
        telefone: "11987654321",
        email: "maria@exemplo.com",
        data_nascimento: "1990-12-31",
        cpf: "52998224725",
        observacoes: "Alergia a lidocaína",
      },
    });
  });
  it("campos opcionais vazios viram null", () => {
    const r = validarPaciente({ nome: "Ana", telefone: "", cpf: "  " }, hoje);
    expect(r.ok && r.dados).toMatchObject({ telefone: null, cpf: null, email: null, data_nascimento: null });
  });
  it("aponta erros por campo", () => {
    const r = validarPaciente(
      { nome: " ", telefone: "123", email: "x@", data_nascimento: "30/02/1990", cpf: "123.456.789-00" },
      hoje,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.campos).sort()).toEqual(["cpf", "data_nascimento", "email", "nome", "telefone"]);
  });
  it("rejeita nascimento no futuro", () => {
    const r = validarPaciente({ nome: "Ana", data_nascimento: "2030-01-01" }, hoje);
    expect(r.ok).toBe(false);
  });
});

describe("parseDataBR e máscara de telefone", () => {
  it("aceita formatos comuns", () => {
    expect(parseDataBR("31/12/1990")).toBe("1990-12-31");
    expect(parseDataBR("1/2/1985")).toBe("1985-02-01");
    expect(parseDataBR("1990-12-31")).toBe("1990-12-31");
    expect(parseDataBR("31.12.1990")).toBe("1990-12-31");
    expect(parseDataBR("05/03/90", 2026)).toBe("1990-03-05");
    expect(parseDataBR("05/03/10", 2026)).toBe("2010-03-05");
    expect(parseDataBR("31/02/1990")).toBeNull();
    expect(parseDataBR("ontem")).toBeNull();
  });
  it("máscara progressiva", () => {
    expect(mascaraTelefone("11")).toBe("(11");
    expect(mascaraTelefone("119876")).toBe("(11) 9876");
    expect(mascaraTelefone("1134567890")).toBe("(11) 3456-7890");
    expect(mascaraTelefone("11987654321")).toBe("(11) 98765-4321");
  });
});

describe("CSV de pacientes", () => {
  it("parseCSV lida com ;, aspas, aspas escapadas, BOM e CRLF", () => {
    const texto = '﻿nome;obs\r\n"Silva; Maria";"disse ""oi"""\r\nAna;\r\n';
    expect(parseCSV(texto)).toEqual([
      ["nome", "obs"],
      ["Silva; Maria", 'disse "oi"'],
      ["Ana", ""],
    ]);
  });
  it("detecta o separador", () => {
    expect(detectarSeparador("nome,telefone\nAna,11")).toBe(",");
    expect(detectarSeparador("nome;telefone")).toBe(";");
    expect(detectarSeparador("nome\ttelefone")).toBe("\t");
  });
  it("mapeia cabeçalhos com sinônimos e acentos", () => {
    expect(mapearCabecalho(["Nome Completo", "Celular", "E-mail", "Data de Nascimento"])).toEqual({
      nome: 0,
      telefone: 1,
      email: 2,
      data_nascimento: 3,
    });
    expect(mapearCabecalho(["Telefone", "Email"])).toBeNull();
  });
  it("valida linhas, ignora linhas vazias e marca telefone repetido", () => {
    const csv = [
      "Nome;Telefone;E-mail;Nascimento",
      "Maria Silva;(11) 98765-4321;maria@ex.com;31/12/1990",
      ";;;",
      ";11999998888;;",
      "Joana;11 98765-4321;;",
      "Carla;123;carla@;99/99/9999",
      "Bia;;;",
    ].join("\n");
    const r = interpretarCSVPacientes(csv, "2026-10-20");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.linhas.map((l) => l.linha)).toEqual([2, 4, 5, 6, 7]);
    expect(r.validas).toBe(2);
    expect(r.comErro).toBe(3);
    expect(r.linhas[0].dados).toMatchObject({ nome: "Maria Silva", telefone: "11987654321", data_nascimento: "1990-12-31" });
    expect(r.linhas[1].erros).toContain("Informe o nome.");
    expect(r.linhas[2].erros[0]).toMatch(/repetido.*linha 2/);
    expect(r.linhas[3].erros.length).toBe(3);
    expect(r.linhas[4].dados).toMatchObject({ nome: "Bia", telefone: null });
  });
  it("erros de arquivo", () => {
    expect(interpretarCSVPacientes("", "2026-10-20")).toMatchObject({ ok: false });
    expect(interpretarCSVPacientes("telefone\n11987654321", "2026-10-20")).toMatchObject({ ok: false });
    expect(interpretarCSVPacientes("nome\n\n", "2026-10-20")).toMatchObject({ ok: false });
  });
});
