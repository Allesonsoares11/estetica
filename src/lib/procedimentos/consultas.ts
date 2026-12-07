import "server-only";

import { jsonArrayFrom } from "kysely/helpers/postgres";
import type { Banco } from "@/lib/db";

export type InsumoResumo = {
  id: string;
  nome: string;
  unidade: string;
  custo_unitario_centavos: number;
  ativo: boolean;
};

export type ProcedimentoCompleto = {
  id: string;
  nome: string;
  descricao: string | null;
  preco_centavos: number;
  duracao_min: number;
  dias_retorno: number | null;
  ativo: boolean;
  ficha: Array<{ insumo: InsumoResumo; quantidade: number }>;
  /** Comissão específica do procedimento (regra sem profissional), em bp. Só a dona enxerga. */
  comissao_bp: number | null;
};

/**
 * Procedimentos com ficha técnica e comissão específica — para a DONA (a RLS de `comissoes`
 * só devolve linhas para ela). `id` opcional filtra um único procedimento.
 */
export async function carregarProcedimentosDona(
  db: Banco,
  clinicaId: string,
  id?: string,
): Promise<ProcedimentoCompleto[]> {
  let q = db
    .selectFrom("procedimentos as p")
    .select((eb) => [
      "p.id",
      "p.nome",
      "p.descricao",
      "p.preco_centavos",
      "p.duracao_min",
      "p.dias_retorno",
      "p.ativo",
      jsonArrayFrom(
        eb
          .selectFrom("procedimento_insumos as pi")
          .innerJoin("insumos as i", "i.id", "pi.insumo_id")
          .select(["pi.quantidade", "i.id", "i.nome", "i.unidade", "i.custo_unitario_centavos", "i.ativo"])
          .whereRef("pi.procedimento_id", "=", "p.id"),
      ).as("ficha"),
    ])
    .where("p.clinica_id", "=", clinicaId)
    .orderBy("p.nome");
  if (id) q = q.where("p.id", "=", id);

  let qc = db
    .selectFrom("comissoes")
    .select(["procedimento_id", "comissao_bp"])
    .where("clinica_id", "=", clinicaId)
    .where("membro_id", "is", null)
    .where("procedimento_id", "is not", null);
  if (id) qc = qc.where("procedimento_id", "=", id);

  const [proc, com] = await Promise.all([q.execute(), qc.execute()]);

  const comissaoPorProc = new Map(com.map((c) => [c.procedimento_id!, c.comissao_bp]));

  return proc.map((p) => ({
    id: p.id,
    nome: p.nome,
    descricao: p.descricao,
    preco_centavos: Number(p.preco_centavos),
    duracao_min: p.duracao_min,
    dias_retorno: p.dias_retorno,
    ativo: p.ativo,
    ficha: p.ficha
      .map((pi) => ({
        quantidade: Number(pi.quantidade),
        insumo: {
          id: pi.id,
          nome: pi.nome,
          unidade: pi.unidade,
          custo_unitario_centavos: Number(pi.custo_unitario_centavos),
          ativo: pi.ativo,
        },
      }))
      .sort((a, b) => a.insumo.nome.localeCompare(b.insumo.nome, "pt-BR")),
    comissao_bp: comissaoPorProc.get(p.id) ?? null,
  }));
}

/** Insumos da clínica (ativos e inativos) com quantos procedimentos usam cada um. */
export async function carregarInsumos(db: Banco, clinicaId: string): Promise<Array<InsumoResumo & { usos: number }>> {
  const linhas = await db
    .selectFrom("insumos as i")
    .select((eb) => [
      "i.id",
      "i.nome",
      "i.unidade",
      "i.custo_unitario_centavos",
      "i.ativo",
      eb
        .selectFrom("procedimento_insumos as pi")
        .select(eb.fn.countAll<number>().as("n"))
        .whereRef("pi.insumo_id", "=", "i.id")
        .as("usos"),
    ])
    .where("i.clinica_id", "=", clinicaId)
    .orderBy("i.nome")
    .execute();
  return linhas.map((i) => ({
    id: i.id,
    nome: i.nome,
    unidade: i.unidade,
    custo_unitario_centavos: Number(i.custo_unitario_centavos),
    ativo: i.ativo,
    usos: Number(i.usos ?? 0),
  }));
}
