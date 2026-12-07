import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getSessao } from "@/lib/auth/sessao";
import { comUsuario } from "@/lib/db";
import type { Papel } from "@/lib/permissoes";

export type { Papel };
export { permissoes } from "@/lib/permissoes";

/** Cookie que guarda a clínica selecionada quando a usuária participa de mais de uma. */
export const COOKIE_CLINICA_ATUAL = "clinica_atual";

export type ClinicaDoUsuario = {
  id: string;
  nome: string;
  corPrimaria: string | null;
  logoUrl: string | null;
  membroId: string;
  nomeMembro: string;
  papel: Papel;
};

export type Contexto = {
  usuario: { id: string; email: string | null };
  /** Clínica atual (null se a usuária ainda não tem clínica). */
  clinica: { id: string; nome: string; corPrimaria: string | null; logoUrl: string | null } | null;
  /** Registro em `membros` da usuária na clínica atual. */
  membro: { id: string; nome: string } | null;
  papel: Papel | null;
  /** Todas as clínicas em que a usuária é membro ativo. */
  clinicas: ClinicaDoUsuario[];
};

export type ContextoCompleto = Contexto & {
  clinica: NonNullable<Contexto["clinica"]>;
  membro: NonNullable<Contexto["membro"]>;
  papel: Papel;
};

/**
 * Usuário logado + clínica atual + papel. Memoizado por requisição (React cache),
 * então pode ser chamado à vontade em layouts, páginas e server actions.
 * Retorna null se não houver usuário logado.
 */
export const getContexto = cache(async (): Promise<Contexto | null> => {
  const usuario = await getSessao();
  if (!usuario) return null;

  // View com as participações da própria usuária (app_usuario não lê membros.user_id).
  const linhas = await comUsuario(usuario.id, (db) =>
    db
      .selectFrom("minhas_participacoes")
      .select(["membro_id", "membro_nome", "papel", "clinica_id", "clinica_nome", "cor_primaria", "logo_url"])
      .orderBy("created_at")
      .execute(),
  );

  // Colunas de view chegam como anuláveis nos tipos gerados; a view só traz membros ativos.
  const clinicas: ClinicaDoUsuario[] = linhas.map((m) => ({
    id: m.clinica_id!,
    nome: m.clinica_nome!,
    corPrimaria: m.cor_primaria,
    logoUrl: m.logo_url,
    membroId: m.membro_id!,
    nomeMembro: m.membro_nome!,
    papel: m.papel!,
  }));

  const preferida = (await cookies()).get(COOKIE_CLINICA_ATUAL)?.value;
  const atual = clinicas.find((c) => c.id === preferida) ?? clinicas[0] ?? null;

  return {
    usuario: { id: usuario.id, email: usuario.email },
    clinica: atual ? { id: atual.id, nome: atual.nome, corPrimaria: atual.corPrimaria, logoUrl: atual.logoUrl } : null,
    membro: atual ? { id: atual.membroId, nome: atual.nomeMembro } : null,
    papel: atual?.papel ?? null,
    clinicas,
  };
});

/**
 * Para páginas: garante usuária logada e com clínica.
 * Sem login -> /login; sem clínica -> /criar-clinica.
 */
export async function exigirContexto(): Promise<ContextoCompleto> {
  const ctx = await getContexto();
  if (!ctx) redirect("/login");
  if (!ctx.clinica || !ctx.membro || !ctx.papel) redirect("/criar-clinica");
  return ctx as ContextoCompleto;
}

export class SemPermissaoError extends Error {
  constructor(mensagem = "Você não tem permissão para esta ação.") {
    super(mensagem);
    this.name = "SemPermissaoError";
  }
}

/**
 * Para server actions e páginas restritas: garante que a usuária tem um dos papéis.
 * Lança SemPermissaoError caso contrário (a RLS do banco também bloqueia — esta
 * checagem serve para dar uma mensagem clara e evitar trabalho à toa).
 *
 *   const ctx = await exigirPapel(["dona"]);
 */
export async function exigirPapel(papeis: readonly Papel[]): Promise<ContextoCompleto> {
  const ctx = await exigirContexto();
  if (!papeis.includes(ctx.papel)) throw new SemPermissaoError();
  return ctx;
}

/**
 * Para páginas restritas (ex.: /financeiro): sem o papel, redireciona para o início
 * em vez de lançar erro.
 */
export async function exigirPapelPagina(papeis: readonly Papel[]): Promise<ContextoCompleto> {
  const ctx = await exigirContexto();
  if (!papeis.includes(ctx.papel))
    redirect(papeis.length === 1 && papeis[0] === "dona" ? "/?aviso=dona" : "/?aviso=restrito");
  return ctx;
}
