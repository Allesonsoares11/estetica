"use server";

import { sql } from "kysely";
import { revalidatePath } from "next/cache";
import { mensagemDeErro, type ResultadoAcao } from "@/lib/acoes";
import { comUsuario } from "@/lib/db";
import { exigirDona, lerPercentual, UUID } from "../_lib/acesso";

const PAPEIS_SEM_LOGIN = ["profissional", "recepcao"] as const;
type PapelSemLogin = (typeof PAPEIS_SEM_LOGIN)[number];

/** Adiciona uma pessoa da equipe SEM login (aparece na agenda e nas comissões). */
export async function adicionarMembro(formData: FormData): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (erro) return erro;

  const campos: Record<string, string> = {};
  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) campos.nome = "Informe o nome.";
  else if (nome.length > 120) campos.nome = "Nome muito longo.";

  const papel = String(formData.get("papel") ?? "") as PapelSemLogin;
  if (!PAPEIS_SEM_LOGIN.includes(papel)) campos.papel = "Escolha a função.";

  const comissao = lerPercentual(formData.get("comissao"));
  if (comissao === "invalido") campos.comissao = "Use um número entre 0 e 100.";

  if (Object.keys(campos).length > 0) return { ok: false, erro: "Confira os campos destacados.", campos };

  // Membro + comissão padrão na mesma transação (tudo ou nada).
  const comissaoBp = typeof comissao === "number" ? comissao : null;
  try {
    await comUsuario(ctx.usuario.id, (db) =>
      sql`select public.adicionar_membro(${ctx.clinica.id}::uuid, ${nome}, ${papel}::public.papel_membro, ${comissaoBp}::integer)`.execute(
        db,
      ),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidatePath("/configuracoes/equipe");
  revalidatePath("/configuracoes/comissoes");
  return { ok: true, mensagem: `${nome} foi adicionada à equipe.` };
}

/** Ativa/desativa alguém da equipe. Desativada: sai da agenda e perde o acesso (se tiver login). */
export async function alterarAtivoMembro(id: string, ativo: boolean): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (erro) return erro;
  if (!UUID.test(id)) return { ok: false, erro: "Pessoa inválida." };
  if (!ativo && id === ctx.membro.id) return { ok: false, erro: "Você não pode desativar a si mesma." };

  let resultado: { erro: string } | { nome: string } | null;
  try {
    resultado = await comUsuario(ctx.usuario.id, async (db) => {
      if (!ativo) {
        const alvo = await db
          .selectFrom("membros")
          .select("papel")
          .where("clinica_id", "=", ctx.clinica.id)
          .where("id", "=", id)
          .executeTakeFirst();
        if (alvo?.papel === "dona") {
          const { n } = await db
            .selectFrom("membros")
            .select((eb) => eb.fn.countAll<number>().as("n"))
            .where("clinica_id", "=", ctx.clinica.id)
            .where("papel", "=", "dona")
            .where("ativo", "=", true)
            .executeTakeFirstOrThrow();
          if (n <= 1) return { erro: "A clínica precisa de pelo menos uma dona ativa." };
        }
      }
      const alterado = await db
        .updateTable("membros")
        .set({ ativo })
        .where("clinica_id", "=", ctx.clinica.id)
        .where("id", "=", id)
        .returning("nome")
        .executeTakeFirst();
      return alterado ?? null;
    });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  if (!resultado) return { ok: false, erro: "Pessoa não encontrada." };
  if ("erro" in resultado) return { ok: false, erro: resultado.erro };

  revalidatePath("/configuracoes/equipe");
  revalidatePath("/configuracoes/comissoes");
  return { ok: true, mensagem: ativo ? `${resultado.nome} foi reativada.` : `${resultado.nome} foi desativada.` };
}
