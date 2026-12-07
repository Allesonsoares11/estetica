import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { alterarAtivoProcedimento } from "@/app/(app)/procedimentos/actions";
import { BotaoAtivo } from "@/components/procedimentos/BotaoAtivo";
import { FormProcedimento } from "@/components/procedimentos/FormProcedimento";
import { Badge, Card, PageHeader } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { comUsuario } from "@/lib/db";
import { carregarInsumos, carregarProcedimentosDona } from "@/lib/procedimentos/consultas";

export const metadata: Metadata = { title: "Editar procedimento" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Edição é só da dona; os demais papéis veem a lista em /procedimentos.
  const ctx = await exigirPapelPagina(["dona"]);
  if (!UUID.test(id)) notFound();

  const [[procedimento], insumos] = await comUsuario(ctx.usuario.id, (db) =>
    Promise.all([carregarProcedimentosDona(db, ctx.clinica.id, id), carregarInsumos(db, ctx.clinica.id)]),
  );
  if (!procedimento) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link
        href="/procedimentos"
        className="inline-flex h-11 items-center gap-1 text-sm text-texto-suave hover:text-texto"
      >
        <ArrowLeft className="size-4" aria-hidden /> Procedimentos
      </Link>
      <PageHeader
        titulo={procedimento.nome}
        descricao={!procedimento.ativo ? <Badge>Desativado</Badge> : "Editar procedimento"}
      />
      <Card>
        <FormProcedimento
          procedimento={{
            id: procedimento.id,
            nome: procedimento.nome,
            descricao: procedimento.descricao,
            preco_centavos: procedimento.preco_centavos,
            duracao_min: procedimento.duracao_min,
            dias_retorno: procedimento.dias_retorno,
            comissao_bp: procedimento.comissao_bp,
            ficha: procedimento.ficha.map((f) => ({ insumo_id: f.insumo.id, quantidade: f.quantidade })),
          }}
          insumos={insumos}
        />
      </Card>
      <BotaoAtivo
        ativo={procedimento.ativo}
        acao={alterarAtivoProcedimento.bind(null, procedimento.id)}
        textoConfirmacao={`Desativar "${procedimento.nome}"? Ele deixa de aparecer para agendar, mas o histórico continua guardado.`}
      />
    </div>
  );
}
