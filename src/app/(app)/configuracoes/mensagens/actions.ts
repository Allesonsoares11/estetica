"use server";

import { revalidatePath } from "next/cache";
import { mensagemDeErro, type ResultadoAcao } from "@/lib/acoes";
import { ROTULO_TIPO_LEMBRETE, type TipoLembrete } from "@/lib/rotulos";
import { comUsuario } from "@/lib/db";
import { exigirDona } from "../_lib/acesso";

const TIPOS = Object.keys(ROTULO_TIPO_LEMBRETE) as TipoLembrete[];
const MAX_CARACTERES = 1000;

export async function salvarModelo(formData: FormData): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (erro) return erro;

  const tipo = String(formData.get("tipo") ?? "") as TipoLembrete;
  if (!TIPOS.includes(tipo)) return { ok: false, erro: "Tipo de mensagem inválido." };
  const texto = String(formData.get("texto") ?? "").trim();
  if (!texto) return { ok: false, erro: "Escreva a mensagem.", campos: { texto: "Obrigatório" } };
  if (texto.length > MAX_CARACTERES) {
    return {
      ok: false,
      erro: `Mensagem muito longa (máximo ${MAX_CARACTERES} caracteres).`,
      campos: { texto: "Muito longa" },
    };
  }

  try {
    await comUsuario(ctx.usuario.id, (db) =>
      db
        .insertInto("modelos_mensagem")
        .values({ clinica_id: ctx.clinica.id, tipo, texto })
        .onConflict((oc) => oc.columns(["clinica_id", "tipo"]).doUpdateSet({ texto }))
        .execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidatePath("/configuracoes/mensagens");
  revalidatePath("/lembretes");
  return { ok: true, mensagem: "Mensagem salva." };
}
