import type { Metadata } from "next";
import { FormNovoMembro, ListaEquipe, type MembroView } from "@/components/configuracoes/Equipe";
import { VoltarConfiguracoes } from "@/components/configuracoes/Voltar";
import { PageHeader } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { comUsuario } from "@/lib/db";
import { formatPercentual } from "@/lib/money";

export const metadata: Metadata = { title: "Equipe" };

export default async function Page() {
  const ctx = await exigirPapelPagina(["dona"]);
  const [membros, comissoes] = await comUsuario(ctx.usuario.id, (db) =>
    Promise.all([
      db
        .selectFrom("membros")
        .select(["id", "nome", "papel", "tem_login", "ativo"])
        .where("clinica_id", "=", ctx.clinica.id)
        .orderBy("ativo", "desc")
        .orderBy("nome")
        .execute(),
      db
        .selectFrom("comissoes")
        .select(["membro_id", "comissao_bp"])
        .where("clinica_id", "=", ctx.clinica.id)
        .where("procedimento_id", "is", null)
        .execute(),
    ]),
  );

  const comissaoPorMembro = new Map(comissoes.map((c) => [c.membro_id, c.comissao_bp]));
  const lista: MembroView[] = membros.map((m) => {
    const bp = comissaoPorMembro.get(m.id);
    return {
      id: m.id,
      nome: m.nome,
      papel: m.papel,
      temLogin: m.tem_login === true,
      ativo: m.ativo,
      comissao: bp != null ? formatPercentual(bp) : null,
      souEu: m.id === ctx.membro.id,
    };
  });

  return (
    <>
      <VoltarConfiguracoes />
      <PageHeader titulo="Equipe" descricao="Quem trabalha na clínica. Pessoas desativadas saem da agenda." />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <ListaEquipe membros={lista} />
        <FormNovoMembro />
      </div>
    </>
  );
}
