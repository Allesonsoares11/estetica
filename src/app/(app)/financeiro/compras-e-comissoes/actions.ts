"use server";

import { revalidatePath } from "next/cache";
import { mensagemDeErro, type ResultadoAcao } from "@/lib/acoes";
import { valorValido } from "@/lib/agenda/regras";
import { exigirPapel, SemPermissaoError } from "@/lib/contexto";
import { hojeSP } from "@/lib/datas";
import { comUsuario } from "@/lib/db";
import { parseQuantidade } from "@/lib/procedimentos/custos";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

async function exigirDona() {
  try {
    return { ctx: await exigirPapel(["dona"]) };
  } catch (e) {
    if (e instanceof SemPermissaoError) return { erro: "Só a dona registra compras e pagamentos de comissão." };
    throw e;
  }
}

const txt = (fd: FormData, c: string) => String(fd.get(c) ?? "").trim();

function revalidar() {
  revalidatePath("/financeiro", "layout");
  revalidatePath("/");
}

/** Lança uma compra de insumo (ou outra saída que não é custo do mês). Mexe só no CAIXA. */
export async function lancarCompra(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (!ctx) return { ok: false, erro: erro! };

  const campos: Record<string, string> = {};
  const tipo = txt(formData, "tipo") === "outro_nao_lucro" ? "outro_nao_lucro" : "compra_insumo";
  const insumoId = txt(formData, "insumo_id") || null;
  if (insumoId && !UUID.test(insumoId)) campos.insumo_id = "Insumo inválido.";
  let descricao = txt(formData, "descricao");
  const quantidadeTxt = txt(formData, "quantidade");
  const quantidade = quantidadeTxt ? parseQuantidade(quantidadeTxt) : null;
  if (quantidadeTxt && quantidade === null) campos.quantidade = "Quantidade inválida.";
  const valor = Number(txt(formData, "valor"));
  if (!txt(formData, "valor") || !valorValido(valor, { permitirZero: false })) campos.valor = "Informe o valor pago.";
  const data = txt(formData, "data_pagamento") || hojeSP();
  if (!RE_DATA.test(data)) campos.data_pagamento = "Data inválida.";
  else if (data > hojeSP()) campos.data_pagamento = "A data não pode ser no futuro.";
  const atualizarCusto = formData.get("atualizar_custo") === "on";

  let insumo: { nome: string; unidade: string } | null = null;
  if (insumoId && !campos.insumo_id) {
    const i = await comUsuario(ctx.usuario.id, (db) =>
      db
        .selectFrom("insumos")
        .select(["nome", "unidade"])
        .where("id", "=", insumoId)
        .where("clinica_id", "=", ctx.clinica.id)
        .executeTakeFirst(),
    ).catch(() => undefined);
    if (!i) campos.insumo_id = "Insumo não encontrado.";
    insumo = i ?? null;
  }
  if (!descricao) descricao = insumo ? `Compra: ${insumo.nome}` : "";
  if (!descricao) campos.descricao = "Descreva a compra.";
  if (atualizarCusto && (!insumo || !quantidade)) {
    campos.quantidade = "Para atualizar o custo do insumo, escolha o insumo e informe a quantidade comprada.";
  }
  if (Object.keys(campos).length) return { ok: false, erro: "Confira os campos destacados.", campos };

  try {
    await comUsuario(ctx.usuario.id, (db) =>
      db
        .insertInto("saidas_caixa")
        .values({
          clinica_id: ctx.clinica.id,
          tipo,
          descricao: descricao.slice(0, 200),
          valor_centavos: valor,
          data_pagamento: data,
          insumo_id: insumoId,
          quantidade,
        })
        .execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  let mensagem = "Compra lançada no caixa.";
  if (atualizarCusto && insumoId && quantidade) {
    // Novo custo unitário vale só para os PRÓXIMOS atendimentos (os realizados ficam congelados).
    const custo = Math.round(valor / quantidade);
    const atualizou = await comUsuario(ctx.usuario.id, (db) =>
      db
        .updateTable("insumos")
        .set({ custo_unitario_centavos: custo })
        .where("id", "=", insumoId)
        .where("clinica_id", "=", ctx.clinica.id)
        .execute(),
    ).then(
      () => true,
      () => false,
    );
    mensagem = !atualizou
      ? "Compra lançada, mas não foi possível atualizar o custo do insumo."
      : "Compra lançada e custo do insumo atualizado para os próximos atendimentos.";
    revalidatePath("/procedimentos", "layout");
  }
  revalidar();
  return { ok: true, mensagem };
}

/** Registra um pagamento de comissão a uma profissional. Mexe só no CAIXA. */
export async function registrarPagamentoComissao(
  _prev: ResultadoAcao | null,
  formData: FormData,
): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (!ctx) return { ok: false, erro: erro! };
  const campos: Record<string, string> = {};
  const membroId = txt(formData, "membro_id");
  if (!UUID.test(membroId)) campos.membro_id = "Escolha a profissional.";
  const valor = Number(txt(formData, "valor"));
  if (!txt(formData, "valor") || !valorValido(valor, { permitirZero: false })) campos.valor = "Informe o valor pago.";
  const data = txt(formData, "data_pagamento") || hojeSP();
  if (!RE_DATA.test(data)) campos.data_pagamento = "Data inválida.";
  else if (data > hojeSP()) campos.data_pagamento = "A data não pode ser no futuro.";
  if (Object.keys(campos).length) return { ok: false, erro: "Confira os campos destacados.", campos };

  let membro: { nome: string } | undefined;
  try {
    membro = await comUsuario(ctx.usuario.id, async (db) => {
      const m = await db
        .selectFrom("membros")
        .select("nome")
        .where("id", "=", membroId)
        .where("clinica_id", "=", ctx.clinica.id)
        .executeTakeFirst();
      if (!m) return undefined;
      await db
        .insertInto("saidas_caixa")
        .values({
          clinica_id: ctx.clinica.id,
          tipo: "pagamento_comissao",
          descricao: `Comissão — ${m.nome}`,
          valor_centavos: valor,
          data_pagamento: data,
          membro_id: membroId,
          observacoes: txt(formData, "observacoes") || null,
        })
        .execute();
      return m;
    });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  if (!membro) return { ok: false, erro: "Profissional não encontrada." };
  revalidar();
  return { ok: true, mensagem: `Pagamento de comissão para ${membro.nome} registrado.` };
}

/** Exclui uma compra ou pagamento lançado por engano (fica na auditoria). */
export async function excluirSaida(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (!ctx) return { ok: false, erro: erro! };
  const id = txt(formData, "id");
  if (!UUID.test(id)) return { ok: false, erro: "Lançamento inválido." };
  let excluidas;
  try {
    excluidas = await comUsuario(ctx.usuario.id, (db) =>
      db
        .deleteFrom("saidas_caixa")
        .where("id", "=", id)
        .where("clinica_id", "=", ctx.clinica.id)
        .returning("id")
        .execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  if (!excluidas.length) return { ok: false, erro: "Lançamento não encontrado." };
  revalidar();
  return { ok: true, mensagem: "Lançamento excluído." };
}
