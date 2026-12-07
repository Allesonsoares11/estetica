"use client";

import { CircleAlert, CircleCheck, Download, FileUp, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { importarPacientes, type RelatorioImportacao } from "@/app/(app)/pacientes/actions";
import { Badge, Button, Card, classesBotao } from "@/components/ui";
import { formatarDataISO } from "@/lib/datas";
import { interpretarCSVPacientes, type ResultadoImportacao } from "@/lib/pacientes/csv";
import { formatarTelefone } from "@/lib/whatsapp";

const MODELO = "nome;telefone;email;nascimento\nMaria da Silva;(11) 98765-4321;maria@email.com;31/12/1990\n";

/** Lê o arquivo como UTF-8; se aparecer caractere inválido (planilha salva em ANSI pelo Excel), relê como Windows-1252. */
async function lerArquivo(arquivo: File): Promise<string> {
  const bytes = await arquivo.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  if (!utf8.includes("�")) return utf8;
  return new TextDecoder("windows-1252").decode(bytes);
}

export function ImportarPacientes({ hoje }: { hoje: string }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [previa, setPrevia] = useState<ResultadoImportacao | null>(null);
  const [mostrarSoErros, setMostrarSoErros] = useState(false);
  const [relatorio, setRelatorio] = useState<RelatorioImportacao | null>(null);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [importando, iniciar] = useTransition();

  function recomecar() {
    setPrevia(null);
    setRelatorio(null);
    setErroEnvio(null);
    setNomeArquivo(null);
    setMostrarSoErros(false);
    if (entrada.current) entrada.current.value = "";
  }

  async function aoEscolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setRelatorio(null);
    setErroEnvio(null);
    setNomeArquivo(arquivo.name);
    if (arquivo.size > 5 * 1024 * 1024) {
      setPrevia({ ok: false, erro: "Arquivo muito grande (máximo 5 MB)." });
      return;
    }
    if (/\.xlsx?$/i.test(arquivo.name)) {
      setPrevia({
        ok: false,
        erro: 'Este é um arquivo do Excel. No Excel, use "Arquivo > Salvar como" e escolha "CSV (separado por vírgulas ou ponto e vírgula)".',
      });
      return;
    }
    setPrevia(interpretarCSVPacientes(await lerArquivo(arquivo), hoje));
  }

  function importar() {
    if (!previa?.ok) return;
    const linhas = previa.linhas
      .filter((l) => l.dados)
      .map((l) => ({
        linha: l.linha,
        nome: l.dados!.nome,
        telefone: l.dados!.telefone,
        email: l.dados!.email,
        data_nascimento: l.dados!.data_nascimento,
      }));
    iniciar(async () => {
      setErroEnvio(null);
      const r = await importarPacientes(linhas);
      if (r.ok) setRelatorio(r.dados ?? { importadas: 0, ignoradas: [] });
      else setErroEnvio(r.erro);
    });
  }

  if (relatorio) {
    const errosPlanilha = previa?.ok ? previa.linhas.filter((l) => !l.dados) : [];
    const totalNaoImportadas = errosPlanilha.length + relatorio.ignoradas.length;
    return (
      <Card>
        <div className="flex flex-col items-center py-4 text-center">
          <CircleCheck className="size-12 text-sucesso" aria-hidden />
          <h2 className="mt-3 text-lg font-semibold">
            {relatorio.importadas === 1 ? "1 paciente importada" : `${relatorio.importadas} pacientes importadas`}
          </h2>
          {totalNaoImportadas > 0 && (
            <p className="mt-1 text-sm text-texto-suave">
              {totalNaoImportadas === 1 ? "1 linha não foi importada" : `${totalNaoImportadas} linhas não foram importadas`}{" "}
              (veja abaixo).
            </p>
          )}
        </div>
        {totalNaoImportadas > 0 && (
          <ul className="mt-2 divide-y divide-borda rounded-[var(--radius-campo)] border border-borda text-sm">
            {[
              ...errosPlanilha.map((l) => ({ linha: l.linha, nome: l.original.nome || "(sem nome)", motivo: l.erros.join(" ") })),
              ...relatorio.ignoradas,
            ]
              .sort((a, b) => a.linha - b.linha)
              .map((l) => (
                <li key={`${l.linha}-${l.motivo}`} className="px-3 py-2">
                  <span className="font-medium">Linha {l.linha}</span> · {l.nome}
                  <span className="block text-perigo">{l.motivo}</span>
                </li>
              ))}
          </ul>
        )}
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href="/pacientes" className={classesBotao({ tamanho: "lg" })}>
            Ver pacientes
          </Link>
          <Button variante="secundaria" tamanho="lg" onClick={recomecar}>
            <RotateCcw className="size-5" aria-hidden /> Importar outro arquivo
          </Button>
        </div>
      </Card>
    );
  }

  const linhasExibidas = previa?.ok ? previa.linhas.filter((l) => !mostrarSoErros || !l.dados) : [];

  return (
    <div className="space-y-4">
      <Card>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-texto">
          <li>
            Na sua planilha, deixe na primeira linha os títulos: <strong>nome</strong>, <strong>telefone</strong>,{" "}
            <strong>email</strong> e <strong>nascimento</strong> (só o nome é obrigatório).
          </li>
          <li>Salve como CSV (no Excel: “Salvar como” → CSV).</li>
          <li>Escolha o arquivo abaixo. Você confere tudo antes de importar.</li>
        </ol>
        <a
          href={`data:text/csv;charset=utf-8,${encodeURIComponent("﻿" + MODELO)}`}
          download="modelo-pacientes.csv"
          className="mt-3 inline-flex h-11 items-center gap-1.5 text-sm font-medium text-primaria hover:text-primaria-hover"
        >
          <Download className="size-4" aria-hidden /> Baixar planilha modelo
        </a>

        <label className="mt-3 flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-cartao)] border-2 border-dashed border-borda bg-superficie-2 p-4 text-center hover:border-primaria">
          <FileUp className="size-8 text-primaria" aria-hidden />
          <span className="font-medium text-texto">{nomeArquivo ?? "Escolher arquivo CSV"}</span>
          <span className="text-xs text-texto-suave">Até 2.000 pacientes por arquivo</span>
          <input
            ref={entrada}
            type="file"
            accept=".csv,text/csv,text/plain"
            className="sr-only"
            onChange={(e) => aoEscolher(e.target.files?.[0])}
          />
        </label>
      </Card>

      {previa && !previa.ok && (
        <div role="alert" className="flex gap-2 rounded-[var(--radius-campo)] bg-perigo-suave px-3 py-3 text-sm text-perigo">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {previa.erro}
        </div>
      )}

      {previa?.ok && (
        <Card
          titulo="Confira antes de importar"
          descricao={
            <>
              <span className="text-sucesso">{previa.validas} prontas para importar</span>
              {previa.comErro > 0 && <span className="text-perigo"> · {previa.comErro} com erro (serão ignoradas)</span>}
            </>
          }
          semPadding
        >
          {previa.comErro > 0 && (
            <label className="flex min-h-11 items-center gap-2 border-b border-borda px-4 text-sm">
              <input
                type="checkbox"
                checked={mostrarSoErros}
                onChange={(e) => setMostrarSoErros(e.target.checked)}
                className="size-5 accent-primaria"
              />
              Mostrar só as linhas com erro
            </label>
          )}
          <ul className="max-h-[50vh] divide-y divide-borda overflow-y-auto">
            {linhasExibidas.slice(0, 500).map((l) => (
              <li key={l.linha} className="flex items-start gap-3 px-4 py-2 text-sm">
                <span className="w-10 shrink-0 pt-0.5 text-xs text-texto-suave tabular-nums">#{l.linha}</span>
                <div className="min-w-0 flex-1">
                  {l.dados ? (
                    <>
                      <p className="font-medium text-texto">{l.dados.nome}</p>
                      <p className="text-texto-suave">
                        {[
                          l.dados.telefone && formatarTelefone(l.dados.telefone),
                          l.dados.email,
                          l.dados.data_nascimento && formatarDataISO(l.dados.data_nascimento),
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Só o nome"}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-medium text-texto">{l.original.nome || "(sem nome)"}</p>
                      <p className="text-perigo">{l.erros.join(" ")}</p>
                    </>
                  )}
                </div>
                {l.dados ? <Badge tom="sucesso">OK</Badge> : <Badge tom="perigo">Erro</Badge>}
              </li>
            ))}
          </ul>
          {linhasExibidas.length > 500 && (
            <p className="border-t border-borda px-4 py-2 text-xs text-texto-suave">
              Mostrando as primeiras 500 linhas de {linhasExibidas.length}.
            </p>
          )}
          <div className="space-y-2 border-t border-borda p-4">
            {erroEnvio && <p className="text-sm text-perigo">{erroEnvio}</p>}
            <p className="text-xs text-texto-suave">
              Pacientes com telefone já cadastrado na clínica não são duplicadas.
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variante="secundaria" tamanho="lg" onClick={recomecar}>
                Escolher outro arquivo
              </Button>
              <Button tamanho="lg" onClick={importar} carregando={importando} disabled={previa.validas === 0}>
                Importar {previa.validas} {previa.validas === 1 ? "paciente" : "pacientes"}
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
