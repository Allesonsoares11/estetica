// MÓDULO: Procedimentos — agente Pacientes/Procedimentos
import { ChevronRight, Clock, FlaskConical, Plus, RotateCcw, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ResumoCustos } from "@/components/procedimentos/ResumoCustos";
import { Badge, Card, classesBotao, EmptyState, PageHeader } from "@/components/ui";
import { exigirContexto } from "@/lib/contexto";
import { comUsuario } from "@/lib/db";
import { formatBRL, formatPercentual } from "@/lib/money";
import { carregarProcedimentosDona } from "@/lib/procedimentos/consultas";
import { resumoCustos } from "@/lib/procedimentos/custos";

export const metadata: Metadata = { title: "Procedimentos" };

function duracaoTexto(min: number) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ salvo?: string }> }) {
  const { salvo } = await searchParams;
  const ctx = await exigirContexto();
  const ehDona = ctx.papel === "dona";

  if (ehDona) return <ListaDona usuarioId={ctx.usuario.id} clinicaId={ctx.clinica.id} salvo={Boolean(salvo)} />;

  // Recepção e profissional: só consulta. Recepção vê o preço (para informar à paciente);
  // profissional vê apenas nome e duração.
  const verPreco = ctx.papel === "recepcao";
  type Linha = {
    id: string;
    nome: string;
    descricao: string | null;
    duracao_min: number;
    dias_retorno: number | null;
    preco_centavos?: number;
  };
  // Profissional: view sem preço (procedimentos_basico). Recepção: tabela com preço.
  const data: Linha[] = await comUsuario(ctx.usuario.id, (db) =>
    verPreco
      ? db
          .selectFrom("procedimentos")
          .select(["id", "nome", "descricao", "duracao_min", "dias_retorno", "preco_centavos"])
          .where("clinica_id", "=", ctx.clinica.id)
          .where("ativo", "=", true)
          .orderBy("nome")
          .execute()
      : (db
          .selectFrom("procedimentos_basico")
          .select(["id", "nome", "descricao", "duracao_min", "dias_retorno"])
          .where("clinica_id", "=", ctx.clinica.id)
          .where("ativo", "=", true)
          .orderBy("nome")
          .execute() as Promise<Linha[]>),
  );

  return (
    <>
      <PageHeader titulo="Procedimentos" descricao="Procedimentos oferecidos pela clínica." />
      {data.length === 0 ? (
        <EmptyState
          icone={Sparkles}
          titulo="Nenhum procedimento cadastrado"
          descricao="A dona da clínica cadastra os procedimentos e preços. Eles aparecem aqui."
        />
      ) : (
        <ul className="divide-y divide-borda overflow-hidden rounded-[var(--radius-cartao)] border border-borda bg-superficie">
          {data.map((p) => (
            <li key={p.id} className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="font-medium text-texto">{p.nome}</p>
                {p.descricao && <p className="text-sm text-texto-suave">{p.descricao}</p>}
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-texto-suave">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" aria-hidden /> {duracaoTexto(p.duracao_min)}
                  </span>
                  {p.dias_retorno && (
                    <span className="inline-flex items-center gap-1">
                      <RotateCcw className="size-3.5" aria-hidden /> retorno em {p.dias_retorno} dias
                    </span>
                  )}
                </p>
              </div>
              {verPreco && p.preco_centavos !== undefined && (
                <span className="shrink-0 font-medium text-texto tabular-nums">
                  {formatBRL(Number(p.preco_centavos))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

async function ListaDona({ usuarioId, clinicaId, salvo }: { usuarioId: string; clinicaId: string; salvo: boolean }) {
  const procedimentos = await comUsuario(usuarioId, (db) => carregarProcedimentosDona(db, clinicaId));
  const ativos = procedimentos.filter((p) => p.ativo);
  const inativos = procedimentos.filter((p) => !p.ativo);

  return (
    <>
      <PageHeader
        titulo="Procedimentos"
        descricao="Os preços são definidos pela sua clínica."
        acoes={
          <Link href="/procedimentos/insumos" className={classesBotao({ variante: "secundaria" })}>
            <FlaskConical className="size-5" aria-hidden /> Insumos
          </Link>
        }
      />

      {salvo && (
        <p role="status" className="mb-4 rounded-[var(--radius-campo)] bg-sucesso-suave px-3 py-2 text-sm text-sucesso">
          Procedimento salvo.
        </p>
      )}

      <Link
        href="/procedimentos/novo"
        className={classesBotao({ tamanho: "lg", bloco: true, className: "mb-4 sm:w-auto" })}
      >
        <Plus className="size-5" aria-hidden /> Novo procedimento
      </Link>

      {procedimentos.length === 0 ? (
        <EmptyState
          icone={Sparkles}
          titulo="Nenhum procedimento cadastrado"
          descricao="Cadastre os procedimentos que a sua clínica oferece, com o preço que você cobra, a duração e os insumos usados."
        />
      ) : (
        <div className="space-y-6">
          <GradeProcedimentos lista={ativos} />
          {inativos.length > 0 && (
            <details className="group">
              <summary className="flex h-11 cursor-pointer items-center text-sm font-medium text-texto-suave">
                Procedimentos desativados ({inativos.length})
              </summary>
              <div className="mt-2">
                <GradeProcedimentos lista={inativos} />
              </div>
            </details>
          )}
        </div>
      )}
    </>
  );
}

function GradeProcedimentos({ lista }: { lista: Awaited<ReturnType<typeof carregarProcedimentosDona>> }) {
  if (lista.length === 0) {
    return <p className="text-sm text-texto-suave">Nenhum procedimento ativo.</p>;
  }
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {lista.map((p) => {
        const resumo = resumoCustos(
          p.preco_centavos,
          p.ficha.map((f) => ({ custoUnitarioCentavos: f.insumo.custo_unitario_centavos, quantidade: f.quantidade })),
          p.comissao_bp,
        );
        return (
          <Link key={p.id} href={`/procedimentos/${p.id}`} className="group block">
            <Card className="h-full transition-colors group-hover:border-primaria">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-texto">{p.nome}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-texto-suave">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5" aria-hidden /> {duracaoTexto(p.duracao_min)}
                    </span>
                    {p.dias_retorno && (
                      <span className="inline-flex items-center gap-1">
                        <RotateCcw className="size-3.5" aria-hidden /> {p.dias_retorno} dias
                      </span>
                    )}
                    {p.comissao_bp !== null && <Badge tom="info">Comissão {formatPercentual(p.comissao_bp)}</Badge>}
                    {!p.ativo && <Badge>Desativado</Badge>}
                  </p>
                </div>
                <ChevronRight className="size-5 shrink-0 text-texto-suave" aria-hidden />
              </div>
              <div className="mt-3">
                <ResumoCustos resumo={resumo} temComissao={p.comissao_bp !== null} compacto />
              </div>
              {p.ficha.length === 0 && <p className="mt-2 text-xs text-texto-suave">Nenhum insumo vinculado ainda.</p>}
            </Card>
          </Link>
        );
      })}
    </div>
  );
}
