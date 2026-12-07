import { FileJson, FileSpreadsheet } from "lucide-react";
import type { Metadata } from "next";
import { VoltarConfiguracoes } from "@/components/configuracoes/Voltar";
import { Card, PageHeader } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";

export const metadata: Metadata = { title: "Exportar meus dados" };

const ARQUIVOS = [
  { arquivo: "pacientes.csv", titulo: "Pacientes", descricao: "Cadastro completo das pacientes" },
  { arquivo: "atendimentos.csv", titulo: "Atendimentos", descricao: "Todos os horários, com status e valor" },
  { arquivo: "recebimentos.csv", titulo: "Recebimentos", descricao: "Tudo o que entrou no caixa, com taxas" },
  { arquivo: "despesas.csv", titulo: "Despesas", descricao: "Contas e custos fixos da clínica" },
];

export default async function Page() {
  await exigirPapelPagina(["dona"]);

  return (
    <>
      <VoltarConfiguracoes />
      <PageHeader
        titulo="Exportar meus dados"
        descricao="Os dados são seus. Baixe quando quiser — sem pedir para ninguém e sem custo."
      />
      <Card titulo="Planilhas (CSV)" descricao="Abrem no Excel e no Google Planilhas.">
        <ul className="grid gap-3 sm:grid-cols-2">
          {ARQUIVOS.map((a) => (
            <li key={a.arquivo}>
              <a
                href={`/configuracoes/dados/exportar?arquivo=${a.arquivo}`}
                download
                className="flex min-h-16 items-center gap-3 rounded-[var(--radius-cartao)] border border-borda p-4 transition-colors hover:bg-superficie-2"
              >
                <FileSpreadsheet className="size-6 shrink-0 text-primaria" aria-hidden />
                <span>
                  <span className="block font-medium text-texto">{`Baixar ${a.titulo}`}</span>
                  <span className="block text-sm text-texto-suave">{a.descricao}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </Card>

      <Card titulo="Tudo em um arquivo (JSON)" descricao="Para levar para outro sistema." className="mt-4">
        <a
          href="/configuracoes/dados/exportar?arquivo=tudo.json"
          download
          className="flex min-h-16 items-center gap-3 rounded-[var(--radius-cartao)] border border-borda p-4 transition-colors hover:bg-superficie-2"
        >
          <FileJson className="size-6 shrink-0 text-primaria" aria-hidden />
          <span>
            <span className="block font-medium text-texto">Baixar todos os dados</span>
            <span className="block text-sm text-texto-suave">Pacientes, atendimentos, recebimentos e despesas</span>
          </span>
        </a>
      </Card>

      <p className="mt-4 text-sm text-texto-suave">
        Atenção: os arquivos têm dados pessoais das pacientes (LGPD). Guarde em local seguro e não compartilhe.
      </p>
    </>
  );
}
