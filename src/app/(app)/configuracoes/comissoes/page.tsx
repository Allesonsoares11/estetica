import type { Metadata } from "next";
import { Excecoes, FormComissoesPadrao, type ExcecaoView } from "@/components/configuracoes/Comissoes";
import { VoltarConfiguracoes } from "@/components/configuracoes/Voltar";
import { PageHeader } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { comUsuario } from "@/lib/db";
import { formatPercentual } from "@/lib/money";
import { NOMES_PAPEL } from "@/lib/permissoes";

export const metadata: Metadata = { title: "Comissões" };

export default async function Page() {
  const ctx = await exigirPapelPagina(["dona"]);
  const [membros, procedimentos, comissoes] = await comUsuario(ctx.usuario.id, (db) =>
    Promise.all([
      db
        .selectFrom("membros")
        .select(["id", "nome", "papel", "ativo"])
        .where("clinica_id", "=", ctx.clinica.id)
        .orderBy("nome")
        .execute(),
      db
        .selectFrom("procedimentos")
        .select(["id", "nome", "ativo"])
        .where("clinica_id", "=", ctx.clinica.id)
        .orderBy("nome")
        .execute(),
      db
        .selectFrom("comissoes")
        .select(["id", "membro_id", "procedimento_id", "comissao_bp"])
        .where("clinica_id", "=", ctx.clinica.id)
        .execute(),
    ]),
  );

  const nomeMembro = new Map(membros.map((m) => [m.id, m.nome]));
  const nomeProc = new Map(procedimentos.map((p) => [p.id, p.nome]));
  const padrao = new Map(
    comissoes.filter((c) => c.membro_id && !c.procedimento_id).map((c) => [c.membro_id!, c.comissao_bp]),
  );

  const ativos = membros.filter((m) => m.ativo);
  const pessoas = ativos.map((m) => ({
    id: m.id,
    nome: m.nome,
    papel: NOMES_PAPEL[m.papel],
    padrao: padrao.has(m.id) ? formatPercentual(padrao.get(m.id)!).replace("%", "") : "",
  }));

  const excecoes: ExcecaoView[] = comissoes
    .filter((c) => c.procedimento_id)
    .map((c) => ({
      id: c.id,
      pessoa: c.membro_id ? (nomeMembro.get(c.membro_id) ?? "Pessoa removida") : "Todas as pessoas",
      procedimento: nomeProc.get(c.procedimento_id!) ?? "Procedimento removido",
      comissao: formatPercentual(c.comissao_bp),
    }))
    .sort((a, b) => a.procedimento.localeCompare(b.procedimento, "pt-BR") || a.pessoa.localeCompare(b.pessoa, "pt-BR"));

  return (
    <>
      <VoltarConfiguracoes />
      <PageHeader
        titulo="Comissões"
        descricao="Percentual do valor do atendimento que fica para quem atendeu. Só você (dona) vê estes valores."
      />
      <p className="mb-4 rounded-[var(--radius-campo)] bg-info-suave p-3 text-sm text-info">
        Ordem usada pelo sistema: exceção da pessoa no procedimento → exceção do procedimento para todas → comissão
        padrão da pessoa → sem comissão. Mudanças valem para os próximos atendimentos marcados como realizados.
      </p>
      <div className="grid gap-6 lg:grid-cols-2">
        <FormComissoesPadrao pessoas={pessoas} />
        <Excecoes
          excecoes={excecoes}
          pessoas={ativos.map((m) => ({ id: m.id, nome: m.nome }))}
          procedimentos={procedimentos.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome }))}
        />
      </div>
    </>
  );
}
