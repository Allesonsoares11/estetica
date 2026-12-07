"use server";

import { sql } from "kysely";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { mensagemDeErro, type ResultadoAcao } from "@/lib/acoes";
import { exigirPapel, SemPermissaoError, type ContextoCompleto } from "@/lib/contexto";
import { hojeSP } from "@/lib/datas";
import { LIMITE_LINHAS_IMPORTACAO } from "@/lib/pacientes/csv";
import { validarPaciente, type DadosPaciente, type EntradaPaciente } from "@/lib/pacientes/validacao";
import { comUsuario } from "@/lib/db";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function contextoEditor(): Promise<ContextoCompleto | { erro: string }> {
  try {
    return await exigirPapel(["dona", "recepcao"]);
  } catch (e) {
    if (e instanceof SemPermissaoError) return { erro: e.message };
    throw e;
  }
}

function texto(formData: FormData, campo: string): string {
  return String(formData.get(campo) ?? "");
}

/** Cria ou edita uma paciente (campo oculto "id" presente = edição). Redireciona para a ficha. */
export async function salvarPaciente(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const ctx = await contextoEditor();
  if ("erro" in ctx) return { ok: false, erro: ctx.erro };

  const id = texto(formData, "id").trim() || null;
  if (id && !UUID.test(id)) return { ok: false, erro: "Paciente inválida." };

  const r = validarPaciente(
    {
      nome: texto(formData, "nome"),
      telefone: texto(formData, "telefone"),
      email: texto(formData, "email"),
      data_nascimento: texto(formData, "data_nascimento"),
      cpf: texto(formData, "cpf"),
      observacoes: texto(formData, "observacoes"),
    },
    hojeSP(),
  );
  if (!r.ok) return { ok: false, erro: "Confira os campos destacados.", campos: r.campos };

  const consentiu = formData.get("consentimento_lgpd") === "on";
  const dados = r.dados;

  let resultado: ResultadoAcao | { pacienteId: string };
  try {
    resultado = await comUsuario(ctx.usuario.id, async (db): Promise<ResultadoAcao | { pacienteId: string }> => {
      // Consentimento: mantém a data original se já existia; registra agora se marcou pela 1ª vez.
      let consentimento_lgpd_em: string | null = null;
      if (consentiu) {
        if (id) {
          const atual = await db
            .selectFrom("pacientes")
            .select("consentimento_lgpd_em")
            .where("id", "=", id)
            .where("clinica_id", "=", ctx.clinica.id)
            .executeTakeFirst();
          consentimento_lgpd_em = atual?.consentimento_lgpd_em ?? new Date().toISOString();
        } else {
          consentimento_lgpd_em = new Date().toISOString();
        }
      }

      // Aviso amigável de telefone duplicado (não bloqueia o banco, mas evita cadastro em dobro).
      if (dados.telefone) {
        let q = db
          .selectFrom("pacientes")
          .select(["id", "nome"])
          .where("clinica_id", "=", ctx.clinica.id)
          .where("telefone", "=", dados.telefone)
          .limit(1);
        if (id) q = q.where("id", "<>", id);
        const dup = await q.execute();
        if (dup.length > 0 && formData.get("confirmar_duplicado") !== "1") {
          return {
            ok: false,
            erro: `Já existe uma paciente com este telefone: ${dup[0].nome}. Se for outra pessoa, toque em "Salvar" de novo.`,
            campos: { telefone: "Telefone já cadastrado.", confirmar_duplicado: "1" },
          };
        }
      }

      const registro = { ...dados, consentimento_lgpd_em };
      if (id) {
        const alterados = await db
          .updateTable("pacientes")
          .set(registro)
          .where("id", "=", id)
          .where("clinica_id", "=", ctx.clinica.id)
          .returning("id")
          .execute();
        if (alterados.length === 0) return { ok: false, erro: "Paciente não encontrada." };
        return { pacienteId: id };
      }
      const novo = await db
        .insertInto("pacientes")
        .values({ ...registro, clinica_id: ctx.clinica.id })
        .returning("id")
        .executeTakeFirstOrThrow();
      return { pacienteId: novo.id };
    });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  if (!("pacienteId" in resultado)) return resultado;
  const pacienteId = resultado.pacienteId;

  revalidatePath("/pacientes");
  redirect(`/pacientes/${pacienteId}?salvo=1`);
}

/** Desativa/reativa (nunca exclui). */
export async function alterarAtivoPaciente(id: string, ativo: boolean): Promise<ResultadoAcao> {
  const ctx = await contextoEditor();
  if ("erro" in ctx) return { ok: false, erro: ctx.erro };
  if (!UUID.test(id)) return { ok: false, erro: "Paciente inválida." };

  let data;
  try {
    data = await comUsuario(ctx.usuario.id, (db) =>
      db
        .updateTable("pacientes")
        .set({ ativo })
        .where("id", "=", id)
        .where("clinica_id", "=", ctx.clinica.id)
        .returning("id")
        .execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  if (data.length === 0) return { ok: false, erro: "Paciente não encontrada." };

  revalidatePath("/pacientes");
  revalidatePath(`/pacientes/${id}`);
  return { ok: true, mensagem: ativo ? "Paciente reativada." : "Paciente desativada." };
}

export type RelatorioImportacao = {
  importadas: number;
  ignoradas: Array<{ linha: number; nome: string; motivo: string }>;
};

/**
 * Importa linhas já pré-validadas no navegador. Valida TUDO de novo no servidor,
 * ignora telefones que já existem na clínica e grava em lotes.
 */
export async function importarPacientes(
  linhas: Array<{ linha: number } & EntradaPaciente>,
): Promise<ResultadoAcao<RelatorioImportacao>> {
  const ctx = await contextoEditor();
  if ("erro" in ctx) return { ok: false, erro: ctx.erro };
  if (!Array.isArray(linhas) || linhas.length === 0) return { ok: false, erro: "Nenhuma linha para importar." };
  if (linhas.length > LIMITE_LINHAS_IMPORTACAO) {
    return { ok: false, erro: `Importe no máximo ${LIMITE_LINHAS_IMPORTACAO} pacientes por vez.` };
  }

  const hoje = hojeSP();
  const ignoradas: RelatorioImportacao["ignoradas"] = [];

  // Telefones já cadastrados na clínica.
  const existentes = new Set<string>();
  try {
    const comTelefone = await comUsuario(ctx.usuario.id, (db) =>
      db
        .selectFrom("pacientes")
        .select("telefone")
        .where("clinica_id", "=", ctx.clinica.id)
        .where("telefone", "is not", null)
        .execute(),
    );
    comTelefone.forEach((p) => p.telefone && existentes.add(p.telefone));
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  const clinicaId = ctx.clinica.id;
  const paraInserir: Array<DadosPaciente & { clinica_id: string }> = [];

  for (const l of linhas) {
    const r = validarPaciente(l, hoje);
    const nome = String(l.nome ?? "").trim() || "(sem nome)";
    if (!r.ok) {
      ignoradas.push({ linha: Number(l.linha) || 0, nome, motivo: Object.values(r.campos).join(" ") });
      continue;
    }
    if (r.dados.telefone && existentes.has(r.dados.telefone)) {
      ignoradas.push({ linha: Number(l.linha) || 0, nome, motivo: "Telefone já cadastrado na clínica." });
      continue;
    }
    if (r.dados.telefone) existentes.add(r.dados.telefone);
    paraInserir.push({ ...r.dados, clinica_id: clinicaId });
  }

  let importadas = 0;
  for (let i = 0; i < paraInserir.length; i += 500) {
    const lote = paraInserir.slice(i, i + 500);
    try {
      // um lote por transação: os lotes já gravados ficam se um posterior falhar
      await comUsuario(ctx.usuario.id, (db) => db.insertInto("pacientes").values(lote).execute());
    } catch (e) {
      revalidatePath("/pacientes");
      return {
        ok: false,
        erro: `${importadas} pacientes foram importadas, mas houve um erro no restante: ${mensagemDeErro(e)}`,
      };
    }
    importadas += lote.length;
  }

  revalidatePath("/pacientes");
  return { ok: true, dados: { importadas, ignoradas } };
}

/** "Excluir dados da paciente (LGPD)": só a dona. Anonimiza cadastro e auditoria; mantém os valores. */
export async function anonimizarPaciente(id: string): Promise<ResultadoAcao> {
  let ctx: ContextoCompleto;
  try {
    ctx = await exigirPapel(["dona"]);
  } catch (e) {
    if (e instanceof SemPermissaoError) return { ok: false, erro: "Só a dona pode excluir os dados de uma paciente." };
    throw e;
  }
  if (!UUID.test(id)) return { ok: false, erro: "Paciente inválida." };

  try {
    const encontrada = await comUsuario(ctx.usuario.id, async (db) => {
      const paciente = await db
        .selectFrom("pacientes")
        .select("id")
        .where("id", "=", id)
        .where("clinica_id", "=", ctx.clinica.id)
        .executeTakeFirst();
      if (!paciente) return false;
      await sql`select public.anonimizar_paciente(${id}::uuid)`.execute(db);
      return true;
    });
    if (!encontrada) return { ok: false, erro: "Paciente não encontrada." };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidatePath("/pacientes");
  revalidatePath(`/pacientes/${id}`);
  return { ok: true, mensagem: "Dados pessoais excluídos." };
}
