"use server";

import { revalidatePath } from "next/cache";
import { mensagemDeErro, type ResultadoAcao } from "@/lib/acoes";
import { exigirPapel, SemPermissaoError } from "@/lib/contexto";
import { comUsuario } from "@/lib/db";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Marca um lembrete pendente como "feito" ou "ignorado". */
export async function marcarLembrete(id: string, status: "feito" | "ignorado"): Promise<ResultadoAcao> {
  let ctx;
  try {
    ctx = await exigirPapel(["dona", "recepcao"]);
  } catch (e) {
    if (e instanceof SemPermissaoError) return { ok: false, erro: e.message };
    throw e;
  }
  if (!UUID.test(id) || (status !== "feito" && status !== "ignorado")) {
    return { ok: false, erro: "Lembrete inválido." };
  }

  let alterados;
  try {
    alterados = await comUsuario(ctx.usuario.id, (db) =>
      db
        .updateTable("lembretes")
        .set({ status, feito_em: status === "feito" ? new Date().toISOString() : null })
        .where("clinica_id", "=", ctx.clinica.id)
        .where("id", "=", id)
        .where("status", "=", "pendente")
        .returning("id")
        .execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  if (!alterados.length) return { ok: false, erro: "Este lembrete já foi resolvido." };

  revalidatePath("/lembretes");
  return { ok: true, mensagem: status === "feito" ? "Marcado como feito." : "Lembrete ignorado." };
}

/** Volta um lembrete para pendente (botão "Desfazer"). */
export async function desfazerLembrete(id: string): Promise<ResultadoAcao> {
  let ctx;
  try {
    ctx = await exigirPapel(["dona", "recepcao"]);
  } catch (e) {
    if (e instanceof SemPermissaoError) return { ok: false, erro: e.message };
    throw e;
  }
  if (!UUID.test(id)) return { ok: false, erro: "Lembrete inválido." };

  try {
    await comUsuario(ctx.usuario.id, (db) =>
      db
        .updateTable("lembretes")
        .set({ status: "pendente", feito_em: null })
        .where("clinica_id", "=", ctx.clinica.id)
        .where("id", "=", id)
        .execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidatePath("/lembretes");
  return { ok: true };
}
