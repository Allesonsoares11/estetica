"use server";

import { sql } from "kysely";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { mensagemDeErro, type ResultadoAcao } from "@/lib/acoes";
import { exigirPapel, SemPermissaoError, type ContextoCompleto } from "@/lib/contexto";
import { valorValido } from "@/lib/agenda/regras";
import { parsePercentual } from "@/lib/money";
import { parseQuantidade } from "@/lib/procedimentos/custos";
import { comUsuario } from "@/lib/db";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function contextoDona(): Promise<ContextoCompleto | { erro: string }> {
  try {
    return await exigirPapel(["dona"]);
  } catch (e) {
    if (e instanceof SemPermissaoError) return { erro: "Só a dona da clínica pode alterar procedimentos e insumos." };
    throw e;
  }
}

const txt = (fd: FormData, campo: string) => String(fd.get(campo) ?? "").trim();

/** Inteiro positivo opcional: "" -> null; inválido -> NaN. */
function inteiroOpcional(valor: string): number | null {
  if (valor === "") return null;
  return /^\d+$/.test(valor) ? Number(valor) : Number.NaN;
}

// ---------------------------------------------------------------------------
// Procedimentos
// ---------------------------------------------------------------------------

export async function salvarProcedimento(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const ctx = await contextoDona();
  if ("erro" in ctx) return { ok: false, erro: ctx.erro };

  const campos: Record<string, string> = {};
  const id = txt(formData, "id") || null;
  if (id && !UUID.test(id)) return { ok: false, erro: "Procedimento inválido." };

  const nome = txt(formData, "nome").replace(/\s+/g, " ");
  if (!nome) campos.nome = "Informe o nome do procedimento.";
  else if (nome.length > 120) campos.nome = "Nome muito longo.";

  const descricao = txt(formData, "descricao") || null;

  // Preço: definido pela clínica (MoneyInput envia centavos). Obrigatório; nunca preenchido pelo sistema.
  const precoTexto = txt(formData, "preco_centavos");
  const preco = precoTexto === "" ? null : Number(precoTexto);
  if (preco === null) campos.preco_centavos = "Informe o preço que a sua clínica cobra.";
  else if (!valorValido(preco)) campos.preco_centavos = "Preço inválido (até R$ 10 milhões).";

  const duracao = inteiroOpcional(txt(formData, "duracao_min"));
  if (duracao === null) campos.duracao_min = "Informe a duração.";
  else if (Number.isNaN(duracao) || duracao < 5 || duracao > 720)
    campos.duracao_min = "Duração entre 5 e 720 minutos (12 horas).";

  const diasRetorno = inteiroOpcional(txt(formData, "dias_retorno"));
  if (diasRetorno !== null && (Number.isNaN(diasRetorno) || diasRetorno < 1 || diasRetorno > 3650))
    campos.dias_retorno = "Use um número de dias entre 1 e 3650, ou deixe em branco.";

  const comissaoTexto = txt(formData, "comissao");
  let comissaoBp: number | null = null;
  if (comissaoTexto !== "") {
    comissaoBp = parsePercentual(comissaoTexto);
    if (comissaoBp === null || comissaoBp < 0 || comissaoBp > 10000)
      campos.comissao = "Percentual inválido (de 0 a 100).";
  }

  // Ficha técnica: JSON [{ insumo_id, quantidade: "0,5" }]
  let ficha: Array<{ insumo_id: string; quantidade: number }> = [];
  try {
    const bruto = JSON.parse(txt(formData, "ficha") || "[]") as Array<{ insumo_id?: unknown; quantidade?: unknown }>;
    if (!Array.isArray(bruto)) throw new Error();
    const vistos = new Set<string>();
    for (const item of bruto) {
      const insumoId = String(item.insumo_id ?? "");
      if (!insumoId) continue; // linha não preenchida
      if (!UUID.test(insumoId)) throw new Error();
      const q = parseQuantidade(String(item.quantidade ?? ""));
      if (q === null) {
        campos.ficha = "Confira as quantidades dos insumos (números maiores que zero, até 3 casas decimais).";
        break;
      }
      if (vistos.has(insumoId)) {
        campos.ficha = "O mesmo insumo aparece duas vezes. Junte as quantidades em uma linha só.";
        break;
      }
      vistos.add(insumoId);
      ficha.push({ insumo_id: insumoId, quantidade: q });
    }
  } catch {
    campos.ficha = "Não foi possível ler os insumos. Tente de novo.";
    ficha = [];
  }

  if (Object.keys(campos).length > 0) return { ok: false, erro: "Confira os campos destacados.", campos };

  // Procedimento + ficha técnica + comissão numa única transação (tudo ou nada).
  let pid: string;
  try {
    const { rows } = await comUsuario(ctx.usuario.id, (db) =>
      sql<{ id: string }>`
        select public.salvar_procedimento(
          ${ctx.clinica.id}::uuid, ${id}::uuid, ${nome}, ${descricao}, ${preco}::bigint, ${duracao}::integer,
          ${diasRetorno}::integer, ${comissaoBp}::integer, ${JSON.stringify(ficha)}::jsonb
        ) as id`.execute(db),
    );
    pid = rows[0].id;
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidatePath("/procedimentos");
  redirect(`/procedimentos?salvo=${pid}`);
}

export async function alterarAtivoProcedimento(id: string, ativo: boolean): Promise<ResultadoAcao> {
  const ctx = await contextoDona();
  if ("erro" in ctx) return { ok: false, erro: ctx.erro };
  if (!UUID.test(id)) return { ok: false, erro: "Procedimento inválido." };
  let data;
  try {
    data = await comUsuario(ctx.usuario.id, (db) =>
      db
        .updateTable("procedimentos")
        .set({ ativo })
        .where("id", "=", id)
        .where("clinica_id", "=", ctx.clinica.id)
        .returning("id")
        .execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  if (!data.length) return { ok: false, erro: "Procedimento não encontrado." };
  revalidatePath("/procedimentos");
  return { ok: true, mensagem: ativo ? "Procedimento reativado." : "Procedimento desativado." };
}

// ---------------------------------------------------------------------------
// Insumos
// ---------------------------------------------------------------------------

export async function salvarInsumo(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const ctx = await contextoDona();
  if ("erro" in ctx) return { ok: false, erro: ctx.erro };

  const campos: Record<string, string> = {};
  const id = txt(formData, "id") || null;
  if (id && !UUID.test(id)) return { ok: false, erro: "Insumo inválido." };

  const nome = txt(formData, "nome").replace(/\s+/g, " ");
  if (!nome) campos.nome = "Informe o nome do insumo.";
  else if (nome.length > 120) campos.nome = "Nome muito longo.";

  const unidade = txt(formData, "unidade");
  if (!unidade) campos.unidade = "Escolha a unidade.";
  else if (unidade.length > 20) campos.unidade = "Unidade inválida.";

  const custoTexto = txt(formData, "custo_unitario_centavos");
  const custo = custoTexto === "" ? null : Number(custoTexto);
  if (custo === null) campos.custo_unitario_centavos = "Informe quanto você paga por unidade.";
  else if (!valorValido(custo)) campos.custo_unitario_centavos = "Valor inválido (até R$ 10 milhões).";

  if (Object.keys(campos).length > 0) return { ok: false, erro: "Confira os campos destacados.", campos };

  const registro = { nome, unidade, custo_unitario_centavos: custo! };
  try {
    const encontrado = await comUsuario(ctx.usuario.id, async (db) => {
      if (id) {
        const alterados = await db
          .updateTable("insumos")
          .set(registro)
          .where("id", "=", id)
          .where("clinica_id", "=", ctx.clinica.id)
          .returning("id")
          .execute();
        return alterados.length > 0;
      }
      await db
        .insertInto("insumos")
        .values({ ...registro, clinica_id: ctx.clinica.id })
        .execute();
      return true;
    });
    if (!encontrado) return { ok: false, erro: "Insumo não encontrado." };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidatePath("/procedimentos/insumos");
  revalidatePath("/procedimentos");
  return { ok: true, mensagem: id ? "Insumo atualizado." : "Insumo cadastrado." };
}

export async function alterarAtivoInsumo(id: string, ativo: boolean): Promise<ResultadoAcao> {
  const ctx = await contextoDona();
  if ("erro" in ctx) return { ok: false, erro: ctx.erro };
  if (!UUID.test(id)) return { ok: false, erro: "Insumo inválido." };
  let data;
  try {
    data = await comUsuario(ctx.usuario.id, (db) =>
      db
        .updateTable("insumos")
        .set({ ativo })
        .where("id", "=", id)
        .where("clinica_id", "=", ctx.clinica.id)
        .returning("id")
        .execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  if (!data.length) return { ok: false, erro: "Insumo não encontrado." };
  revalidatePath("/procedimentos/insumos");
  revalidatePath("/procedimentos");
  return { ok: true, mensagem: ativo ? "Insumo reativado." : "Insumo desativado." };
}
