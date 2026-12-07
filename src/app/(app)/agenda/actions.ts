"use server";

import { sql, type NotNull } from "kysely";
import { jsonArrayFrom } from "kysely/helpers/postgres";
import { revalidatePath } from "next/cache";
import { mensagemDeErro, type ResultadoAcao } from "@/lib/acoes";
import {
  calcularFim,
  dataValida,
  encontrarConflitos,
  exigeMotivo,
  horaValida,
  jaComecou,
  podeForcarEncaixe,
  podeMudarStatus,
  resumirRecebimentos,
  STATUS_QUE_OCUPAM_AGENDA,
  validarValorRecebimento,
  valorValido,
} from "@/lib/agenda/regras";
import { exigirPapel, SemPermissaoError, type ContextoCompleto, type Papel } from "@/lib/contexto";
import { combinarDataHoraSP, formatarHora, hojeSP } from "@/lib/datas";
import { comUsuario } from "@/lib/db";
import type { FormaPagamento, StatusAtendimento, TipoRecebimento } from "@/lib/rotulos";
import { formatBRL } from "@/lib/money";
import { ROTULO_STATUS_ATENDIMENTO } from "@/lib/rotulos";
import { telefoneParaBanco } from "@/lib/whatsapp";

const TODOS: Papel[] = ["dona", "recepcao", "profissional"];
const RECEPCAO: Papel[] = ["dona", "recepcao"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function contexto(papeis: Papel[]): Promise<ContextoCompleto | { erro: string }> {
  try {
    return await exigirPapel(papeis);
  } catch (e) {
    if (e instanceof SemPermissaoError) return { erro: e.message };
    throw e;
  }
}

function texto(formData: FormData, campo: string): string {
  return String(formData.get(campo) ?? "").trim();
}

function revalidarAgenda(id?: string) {
  revalidatePath("/agenda");
  if (id) revalidatePath(`/agenda/${id}`);
  revalidatePath("/");
}

// ---------------------------------------------------------------------------
// Pacientes (busca + cadastro rápido no agendamento)
// ---------------------------------------------------------------------------

export type PacienteResumo = { id: string; nome: string; telefone: string | null };

export async function buscarPacientes(termo: string): Promise<PacienteResumo[]> {
  const ctx = await contexto(RECEPCAO);
  if ("erro" in ctx) return [];
  const limpo = termo.trim().slice(0, 80);
  if (limpo.length < 2) return [];
  // Busca no banco sem acento e sem diferenciar maiúsculas ("araujo" acha "Araújo").
  try {
    const { rows } = await comUsuario(ctx.usuario.id, (db) =>
      sql<PacienteResumo>`select id, nome, telefone from public.buscar_pacientes(${ctx.clinica.id}::uuid, ${limpo}, 8)`.execute(
        db,
      ),
    );
    return rows;
  } catch (e) {
    console.error("[agenda] erro na busca de pacientes:", e instanceof Error ? e.message : e);
    return [];
  }
}

export async function cadastrarPacienteRapido(
  _prev: ResultadoAcao<PacienteResumo> | null,
  formData: FormData,
): Promise<ResultadoAcao<PacienteResumo>> {
  const ctx = await contexto(RECEPCAO);
  if ("erro" in ctx) return { ok: false, erro: ctx.erro };

  const nome = texto(formData, "nome");
  const telefoneDigitado = texto(formData, "telefone");
  const campos: Record<string, string> = {};
  if (!nome) campos.nome = "Informe o nome.";
  const telefone = telefoneParaBanco(telefoneDigitado);
  if (!telefoneDigitado) campos.telefone = "Informe o telefone com DDD.";
  else if (!telefone) campos.telefone = "Telefone inválido. Ex.: (11) 98765-4321";
  if (Object.keys(campos).length) return { ok: false, erro: "Confira os dados da paciente.", campos };

  let data: PacienteResumo;
  try {
    data = await comUsuario(ctx.usuario.id, (db) =>
      db
        .insertInto("pacientes")
        .values({ clinica_id: ctx.clinica.id, nome, telefone })
        .returning(["id", "nome", "telefone"])
        .executeTakeFirstOrThrow(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidatePath("/pacientes");
  return { ok: true, dados: data, mensagem: "Paciente cadastrada." };
}

// ---------------------------------------------------------------------------
// Agendar / reagendar
// ---------------------------------------------------------------------------

export type DadosAgendamento = { id: string; data: string };

export async function salvarAgendamento(
  _prev: ResultadoAcao<DadosAgendamento> | null,
  formData: FormData,
): Promise<ResultadoAcao<DadosAgendamento>> {
  const ctx = await contexto(RECEPCAO);
  if ("erro" in ctx) return { ok: false, erro: ctx.erro };

  const id = texto(formData, "id") || null;
  const pacienteId = texto(formData, "paciente_id");
  const procedimentoId = texto(formData, "procedimento_id");
  const profissionalId = texto(formData, "profissional_id");
  const data = texto(formData, "data");
  const hora = texto(formData, "hora");
  const duracao = Number(texto(formData, "duracao"));
  const valorTexto = texto(formData, "valor");
  const valor = Number(valorTexto);
  const observacoes = texto(formData, "observacoes") || null;
  const forcar = formData.get("forcar") === "1";

  const campos: Record<string, string> = {};
  if (!id && !pacienteId) campos.paciente_id = "Escolha a paciente.";
  if (!procedimentoId) campos.procedimento_id = "Escolha o procedimento.";
  if (!profissionalId) campos.profissional_id = "Escolha quem vai atender.";
  if (!dataValida(data)) campos.data = "Informe a data.";
  if (!horaValida(hora)) campos.hora = "Informe o horário.";
  if (!Number.isInteger(duracao) || duracao < 5 || duracao > 720) campos.duracao = "Duração entre 5 e 720 minutos.";
  if (valorTexto === "" || !valorValido(valor)) campos.valor = "Informe o valor fechado (até R$ 10 milhões).";
  if (Object.keys(campos).length) return { ok: false, erro: "Confira os campos destacados.", campos };

  const inicio = combinarDataHoraSP(data, hora);
  const fim = calcularFim(inicio, duracao);

  // Conflito de horário do profissional
  let ocupados;
  try {
    ocupados = await comUsuario(ctx.usuario.id, (db) =>
      db
        .selectFrom("atendimentos as a")
        .leftJoin("pacientes as p", "p.id", "a.paciente_id")
        .leftJoin("procedimentos as pr", "pr.id", "a.procedimento_id")
        .leftJoin("membros as m", "m.id", "a.profissional_id")
        .select([
          "a.id",
          "a.profissional_id",
          "a.inicio",
          "a.fim",
          "a.status",
          "p.nome as paciente_nome",
          "pr.nome as procedimento_nome",
          "m.nome as membro_nome",
        ])
        .where("a.clinica_id", "=", ctx.clinica.id)
        .where("a.profissional_id", "=", profissionalId)
        .where("a.status", "in", [...STATUS_QUE_OCUPAM_AGENDA])
        .where("a.inicio", "<", fim.toISOString())
        .where("a.fim", ">", inicio.toISOString())
        .execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  const conflitos = encontrarConflitos({ profissionalId, inicio, fim, ignorarId: id }, ocupados);
  if (conflitos.length && !(forcar && podeForcarEncaixe(ctx.papel))) {
    const c = conflitos[0];
    const quem = c.membro_nome ?? "A profissional";
    const detalhe = `${quem} já tem ${c.procedimento_nome ?? "um atendimento"} com ${c.paciente_nome ?? "outra paciente"} das ${formatarHora(c.inicio)} às ${formatarHora(c.fim)}${conflitos.length > 1 ? ` (e mais ${conflitos.length - 1})` : ""}.`;
    return {
      ok: false,
      erro: podeForcarEncaixe(ctx.papel)
        ? `Horário ocupado. ${detalhe} Escolha outro horário ou marque "Encaixar mesmo assim".`
        : `Horário ocupado. ${detalhe} Escolha outro horário ou peça à dona para fazer o encaixe.`,
      campos: { conflito: "1", hora: "Horário ocupado" },
    };
  }

  if (id) {
    try {
      await comUsuario(ctx.usuario.id, (db) =>
        db
          .updateTable("atendimentos")
          .set({
            procedimento_id: procedimentoId,
            profissional_id: profissionalId,
            inicio: inicio.toISOString(),
            fim: fim.toISOString(),
            valor_fechado_centavos: valor,
            observacoes,
          })
          .where("id", "=", id)
          .where("clinica_id", "=", ctx.clinica.id)
          .execute(),
      );
    } catch (e) {
      return { ok: false, erro: mensagemDeErro(e) };
    }
    revalidarAgenda(id);
    return { ok: true, dados: { id, data }, mensagem: "Atendimento atualizado." };
  }

  let novo;
  try {
    novo = await comUsuario(ctx.usuario.id, (db) =>
      db
        .insertInto("atendimentos")
        .values({
          clinica_id: ctx.clinica.id,
          paciente_id: pacienteId,
          procedimento_id: procedimentoId,
          profissional_id: profissionalId,
          inicio: inicio.toISOString(),
          fim: fim.toISOString(),
          valor_fechado_centavos: valor,
          observacoes,
        })
        .returning("id")
        .executeTakeFirstOrThrow(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidarAgenda();
  return { ok: true, dados: { id: novo.id, data }, mensagem: "Atendimento agendado." };
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

export async function mudarStatus(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const ctx = await contexto(TODOS);
  if ("erro" in ctx) return { ok: false, erro: ctx.erro };

  const id = texto(formData, "id");
  const para = texto(formData, "status") as StatusAtendimento;
  const motivo = texto(formData, "motivo");
  if (!id || !(para in ROTULO_STATUS_ATENDIMENTO)) return { ok: false, erro: "Status inválido." };
  if (!UUID.test(id)) return { ok: false, erro: "Atendimento não encontrado." };

  // agenda_itens: a profissional só encontra os próprios atendimentos.
  let atual;
  try {
    atual = await comUsuario(ctx.usuario.id, (db) =>
      db
        .selectFrom("agenda_itens")
        .select(["status", "inicio"])
        .where("id", "=", id)
        .where("clinica_id", "=", ctx.clinica.id)
        .$narrowType<{ status: NotNull; inicio: NotNull }>()
        .executeTakeFirst(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  if (!atual) return { ok: false, erro: "Atendimento não encontrado." };

  if (!podeMudarStatus(atual.status, para, ctx.papel)) {
    return {
      ok: false,
      erro: `Não é possível mudar de "${ROTULO_STATUS_ATENDIMENTO[atual.status]}" para "${ROTULO_STATUS_ATENDIMENTO[para]}".`,
    };
  }
  if (para === "realizado" && !jaComecou(atual.inicio)) {
    return { ok: false, erro: "Só dá para marcar como realizado depois que o horário do atendimento começar." };
  }
  if (exigeMotivo(para) && !motivo) {
    return { ok: false, erro: "Conte o motivo do cancelamento.", campos: { motivo: "Obrigatório" } };
  }

  // RPC: o banco aplica as regras por papel (tg_atendimento_regras) e as automações.
  try {
    await comUsuario(ctx.usuario.id, (db) =>
      sql`select public.mudar_status_atendimento(${id}::uuid, ${para}::public.status_atendimento, ${
        para === "cancelado" ? motivo : null
      }::text)`.execute(db),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidarAgenda(id);
  revalidatePath("/lembretes");
  revalidatePath("/financeiro");
  return { ok: true, mensagem: `Marcado como ${ROTULO_STATUS_ATENDIMENTO[para].toLowerCase()}.` };
}

// ---------------------------------------------------------------------------
// Recebimentos (dona e recepção)
// ---------------------------------------------------------------------------

const TIPOS_RECEBIMENTO: TipoRecebimento[] = ["sinal", "parcela", "quitacao"];
const FORMAS: FormaPagamento[] = ["pix", "dinheiro", "debito", "credito", "boleto", "outro"];

export async function registrarRecebimento(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const ctx = await contexto(RECEPCAO);
  if ("erro" in ctx) return { ok: false, erro: ctx.erro };

  const atendimentoId = texto(formData, "atendimento_id");
  const tipo = texto(formData, "tipo") as TipoRecebimento;
  const forma = texto(formData, "forma") as FormaPagamento;
  const parcelas = forma === "credito" ? Number(texto(formData, "parcelas") || "1") : 1;
  const valorTexto = texto(formData, "valor");
  const valor = Number(valorTexto);
  const recebidoEm = texto(formData, "recebido_em") || hojeSP();
  const observacoes = texto(formData, "observacoes") || null;

  const campos: Record<string, string> = {};
  if (!TIPOS_RECEBIMENTO.includes(tipo)) campos.tipo = "Escolha o tipo.";
  if (!FORMAS.includes(forma)) campos.forma = "Escolha a forma de pagamento.";
  if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > 24) campos.parcelas = "Entre 1 e 24 parcelas.";
  if (valorTexto === "" || !valorValido(valor, { permitirZero: false })) campos.valor = "Informe o valor recebido.";
  if (!dataValida(recebidoEm)) campos.recebido_em = "Informe a data.";
  else if (recebidoEm > hojeSP()) campos.recebido_em = "A data não pode ser no futuro.";
  if (Object.keys(campos).length) return { ok: false, erro: "Confira os campos destacados.", campos };

  if (!UUID.test(atendimentoId)) return { ok: false, erro: "Atendimento não encontrado." };
  let atendimento;
  try {
    atendimento = await comUsuario(ctx.usuario.id, (db) =>
      db
        .selectFrom("atendimentos as a")
        .select((eb) => [
          "a.id",
          "a.paciente_id",
          "a.status",
          "a.valor_fechado_centavos",
          jsonArrayFrom(
            eb.selectFrom("recebimentos as r").select("r.valor_centavos").whereRef("r.atendimento_id", "=", "a.id"),
          ).as("recebimentos"),
        ])
        .where("a.id", "=", atendimentoId)
        .where("a.clinica_id", "=", ctx.clinica.id)
        .executeTakeFirst(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  if (!atendimento) return { ok: false, erro: "Atendimento não encontrado." };

  // Não aceita pagamento acima do que falta (o banco repete a regra, à prova de cliques duplos).
  const resumo = resumirRecebimentos(atendimento.valor_fechado_centavos, atendimento.recebimentos, atendimento.status);
  const checagem = validarValorRecebimento(valor, resumo);
  if (!checagem.ok) {
    return {
      ok: false,
      erro: `${checagem.erro} Falta ${formatBRL(resumo.falta)}.`,
      campos: { valor: "Maior que o que falta." },
    };
  }

  // taxa_valor_centavos omitido: o banco calcula pela tabela de taxas da clínica.
  try {
    await comUsuario(ctx.usuario.id, (db) =>
      db
        .insertInto("recebimentos")
        .values({
          clinica_id: ctx.clinica.id,
          atendimento_id: atendimento.id,
          paciente_id: atendimento.paciente_id,
          tipo,
          forma,
          parcelas,
          valor_centavos: valor,
          recebido_em: recebidoEm,
          observacoes,
        })
        .execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidarAgenda(atendimento.id);
  revalidatePath("/financeiro");
  return { ok: true, mensagem: "Pagamento registrado." };
}

export type PrevisaoTaxa =
  | { ok: true; taxaBp: number; parcelasFaixa: number; cadastrada: boolean; taxaCentavos: number }
  | { ok: false; erro: string };

type RespostaPreverTaxa = {
  ok: boolean;
  erro?: string;
  taxa_bp?: number;
  parcelas_faixa?: number;
  cadastrada?: boolean;
  taxa_centavos?: number;
};

/** Mostra, antes de salvar, a taxa que será aplicada (a recepção não lê a tabela de taxas). */
export async function preverTaxa(forma: FormaPagamento, parcelas: number, valor: number): Promise<PrevisaoTaxa> {
  const ctx = await contexto(RECEPCAO);
  if ("erro" in ctx) return { ok: false, erro: ctx.erro };
  if (!FORMAS.includes(forma)) return { ok: false, erro: "Forma de pagamento inválida." };
  let r: RespostaPreverTaxa;
  try {
    const { rows } = await comUsuario(ctx.usuario.id, (db) =>
      sql<{ r: RespostaPreverTaxa }>`select public.prever_taxa(
        ${ctx.clinica.id}::uuid,
        ${forma}::public.forma_pagamento,
        ${Number.isInteger(parcelas) ? parcelas : 1}::integer,
        ${valorValido(valor) ? valor : 0}::bigint
      ) as r`.execute(db),
    );
    r = rows[0].r;
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  if (!r.ok) return { ok: false, erro: r.erro ?? "Não foi possível calcular a taxa." };
  return {
    ok: true,
    taxaBp: r.taxa_bp ?? 0,
    parcelasFaixa: r.parcelas_faixa ?? 1,
    cadastrada: r.cadastrada ?? false,
    taxaCentavos: r.taxa_centavos ?? 0,
  };
}

/** Estorna (exclui) um pagamento — só a dona, com motivo; fica registrado na auditoria. */
export async function estornarRecebimento(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const ctx = await contexto(["dona"]);
  if ("erro" in ctx) return { ok: false, erro: "Só a dona pode estornar um pagamento." };
  const id = texto(formData, "id");
  const motivo = texto(formData, "motivo");
  if (!UUID.test(id)) return { ok: false, erro: "Pagamento inválido." };
  if (!motivo) return { ok: false, erro: "Conte o motivo do estorno.", campos: { motivo: "Obrigatório" } };

  let rec;
  try {
    rec = await comUsuario(ctx.usuario.id, async (db) => {
      const encontrado = await db
        .selectFrom("recebimentos")
        .select("atendimento_id")
        .where("id", "=", id)
        .where("clinica_id", "=", ctx.clinica.id)
        .executeTakeFirst();
      if (encontrado) await sql`select public.estornar_recebimento(${id}::uuid, ${motivo}::text)`.execute(db);
      return encontrado;
    });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  if (!rec) return { ok: false, erro: "Pagamento não encontrado." };

  revalidarAgenda(rec.atendimento_id ?? undefined);
  revalidatePath("/financeiro", "layout");
  return { ok: true, mensagem: "Pagamento estornado." };
}

/**
 * Corrige o valor fechado de um atendimento JÁ REALIZADO (só a dona). O banco recalcula
 * apenas comissão e imposto deste atendimento, com os percentuais congelados no dia.
 */
export async function alterarValorRealizado(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const ctx = await contexto(["dona"]);
  if ("erro" in ctx) return { ok: false, erro: "Só a dona pode mudar o valor de um atendimento já realizado." };
  const id = texto(formData, "id");
  const valorTexto = texto(formData, "valor");
  const valor = Number(valorTexto);
  if (!UUID.test(id)) return { ok: false, erro: "Atendimento inválido." };
  if (valorTexto === "" || !valorValido(valor)) {
    return { ok: false, erro: "Informe o valor.", campos: { valor: "Valor inválido." } };
  }
  let alterados;
  try {
    alterados = await comUsuario(ctx.usuario.id, (db) =>
      db
        .updateTable("atendimentos")
        .set({ valor_fechado_centavos: valor })
        .where("id", "=", id)
        .where("clinica_id", "=", ctx.clinica.id)
        .where("status", "=", "realizado")
        .returning("id")
        .execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  if (!alterados.length) return { ok: false, erro: "Atendimento realizado não encontrado." };
  revalidarAgenda(id);
  revalidatePath("/financeiro", "layout");
  return { ok: true, mensagem: "Valor atualizado. Comissão e imposto foram recalculados." };
}

/** "Receber e concluir": registra a quitação do que falta e marca como realizado, em um passo só. */
export async function receberEConcluir(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const ctx = await contexto(RECEPCAO);
  if ("erro" in ctx) return { ok: false, erro: ctx.erro };
  const id = texto(formData, "id");
  const forma = texto(formData, "forma") as FormaPagamento;
  const parcelas = forma === "credito" ? Number(texto(formData, "parcelas") || "1") : 1;
  if (!UUID.test(id)) return { ok: false, erro: "Atendimento inválido." };
  if (!FORMAS.includes(forma))
    return { ok: false, erro: "Escolha a forma de pagamento.", campos: { forma: "Obrigatório" } };
  if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > 24) return { ok: false, erro: "Parcelas inválidas." };

  let recebido: number | null;
  try {
    recebido = await comUsuario(ctx.usuario.id, async (db) => {
      const at = await db
        .selectFrom("atendimentos")
        .select("id")
        .where("id", "=", id)
        .where("clinica_id", "=", ctx.clinica.id)
        .executeTakeFirst();
      if (!at) return null;
      const { rows } = await sql<{ recebido: number }>`select public.receber_e_concluir(
        ${id}::uuid, ${forma}::public.forma_pagamento, ${parcelas}::integer
      ) as recebido`.execute(db);
      return Number(rows[0]?.recebido ?? 0);
    });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  if (recebido === null) return { ok: false, erro: "Atendimento não encontrado." };

  revalidarAgenda(id);
  revalidatePath("/financeiro", "layout");
  revalidatePath("/lembretes");
  return {
    ok: true,
    mensagem: recebido > 0 ? `Recebido ${formatBRL(recebido)} e atendimento concluído.` : "Atendimento concluído.",
  };
}
