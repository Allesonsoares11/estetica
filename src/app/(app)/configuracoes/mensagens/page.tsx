import type { Metadata } from "next";
import { EditorMensagem } from "@/components/configuracoes/EditorMensagem";
import { VoltarConfiguracoes } from "@/components/configuracoes/Voltar";
import { PageHeader } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { comUsuario } from "@/lib/db";
import { DESCRICAO_PLACEHOLDER, MODELOS_PADRAO, PLACEHOLDERS } from "@/lib/lembretes/mensagem";
import { ORDEM_TIPOS } from "@/lib/lembretes/motivo";
import type { TipoLembrete } from "@/lib/rotulos";

export const metadata: Metadata = { title: "Mensagens do WhatsApp" };

export default async function Page() {
  const ctx = await exigirPapelPagina(["dona"]);
  const data = await comUsuario(ctx.usuario.id, (db) =>
    db.selectFrom("modelos_mensagem").select(["tipo", "texto"]).where("clinica_id", "=", ctx.clinica.id).execute(),
  );
  const textos = new Map<TipoLembrete, string>(data.map((m) => [m.tipo, m.texto]));

  return (
    <>
      <VoltarConfiguracoes />
      <PageHeader
        titulo="Mensagens do WhatsApp"
        descricao="Textos que já vão prontos quando você toca em “Chamar no WhatsApp” nos lembretes."
      />
      <div className="mb-5 rounded-[var(--radius-cartao)] border border-borda bg-superficie p-4 text-sm">
        <p className="font-medium text-texto">Informações automáticas</p>
        <p className="mt-1 text-texto-suave">
          Toque em um código para colocá-lo no texto. O sistema troca pelo valor certo:
        </p>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          {PLACEHOLDERS.map((p) => (
            <li key={p}>
              <code className="font-mono text-primaria">{`{${p}}`}</code>{" "}
              <span className="text-texto-suave">— {DESCRICAO_PLACEHOLDER[p]}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-texto-suave">A pré-visualização usa dados de exemplo (Fernanda, Limpeza de pele).</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {ORDEM_TIPOS.map((tipo) => (
          <EditorMensagem
            key={tipo}
            tipo={tipo}
            textoInicial={textos.get(tipo) ?? MODELOS_PADRAO[tipo]}
            nomeClinica={ctx.clinica.nome}
          />
        ))}
      </div>
    </>
  );
}
