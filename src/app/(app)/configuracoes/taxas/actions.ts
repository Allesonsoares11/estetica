"use server";

import { revalidatePath } from "next/cache";
import { mensagemDeErro, type ResultadoAcao } from "@/lib/acoes";
import type { FormaPagamento } from "@/lib/rotulos";
import { comUsuario } from "@/lib/db";
import { exigirDona, lerPercentual } from "../_lib/acesso";
import { CAMPOS_TAXA, nomeCampoTaxa } from "./campos";

/**
 * Salva a tabela de taxas. Campo vazio = forma sem taxa cadastrada (a linha é removida).
 * Linhas fora da tela (ex.: crédito 13x–24x criadas por outro caminho) não são tocadas.
 */
export async function salvarTaxas(formData: FormData): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (erro) return erro;

  const campos: Record<string, string> = {};
  const gravar: Array<{ clinica_id: string; forma: FormaPagamento; parcelas: number; taxa_bp: number }> = [];
  const remover: Array<{ forma: FormaPagamento; parcelas: number }> = [];

  for (const { forma, parcelas } of CAMPOS_TAXA) {
    const nome = nomeCampoTaxa(forma, parcelas);
    const bp = lerPercentual(formData.get(nome));
    if (bp === "invalido") campos[nome] = "Use um número entre 0 e 100.";
    else if (bp === null) remover.push({ forma, parcelas });
    else gravar.push({ clinica_id: ctx.clinica.id, forma, parcelas, taxa_bp: bp });
  }
  if (Object.keys(campos).length > 0) return { ok: false, erro: "Confira as taxas destacadas.", campos };

  try {
    await comUsuario(ctx.usuario.id, async (db) => {
      if (gravar.length > 0) {
        await db
          .insertInto("taxas_forma_pagamento")
          .values(gravar)
          .onConflict((oc) =>
            oc
              .columns(["clinica_id", "forma", "parcelas"])
              .doUpdateSet((eb) => ({ taxa_bp: eb.ref("excluded.taxa_bp") })),
          )
          .execute();
      }
      for (const r of remover) {
        await db
          .deleteFrom("taxas_forma_pagamento")
          .where("clinica_id", "=", ctx.clinica.id)
          .where("forma", "=", r.forma)
          .where("parcelas", "=", r.parcelas)
          .execute();
      }
    });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidatePath("/configuracoes/taxas");
  return { ok: true, mensagem: "Taxas salvas. Valem para os próximos recebimentos." };
}
