import "server-only";

import type { ItemLembreteView } from "@/components/lembretes/tipos";
import { sql } from "kysely";
import type { ContextoCompleto } from "@/lib/contexto";
import { comUsuario } from "@/lib/db";
import { adicionarDias, type DataISO } from "@/lib/datas";
import { MODELOS_PADRAO, preencherMensagem, valoresDoLembrete } from "@/lib/lembretes/mensagem";
import { motivoLembrete, textoAtraso } from "@/lib/lembretes/motivo";
import type { TipoLembrete } from "@/lib/rotulos";
import { formatarTelefone, linkWhatsApp, normalizarTelefoneBR } from "@/lib/whatsapp";

/** Limite de segurança: lembretes pendentes carregados por vez. */
const LIMITE = 500;

/**
 * Gera os lembretes do dia (idempotente — veja a migration *_lembretes_gerar_lembretes.sql).
 * Só dona/recepção podem gerar. Falha aqui não impede a tela de abrir.
 */
export async function gerarLembretesDoDia(ctx: ContextoCompleto, hoje: DataISO): Promise<number> {
  if (ctx.papel !== "dona" && ctx.papel !== "recepcao") return 0;
  try {
    const { rows } = await comUsuario(ctx.usuario.id, (db) =>
      sql<{
        criados: number;
      }>`select public.gerar_lembretes(${ctx.clinica.id}::uuid, ${hoje}::date) as criados`.execute(db),
    );
    return rows[0]?.criados ?? 0;
  } catch (e) {
    console.error("[lembretes] erro ao gerar lembretes:", e instanceof Error ? e.message : e);
    return 0;
  }
}

/** Lembretes pendentes até `hoje + 7`, já com motivo, mensagem e link do WhatsApp. */
export async function carregarLembretes(ctx: ContextoCompleto, hoje: DataISO): Promise<ItemLembreteView[]> {
  // left joins: paciente/atendimento/procedimento que a RLS esconder vêm nulos
  const { lembretes, modelos } = await comUsuario(ctx.usuario.id, async (db) => ({
    lembretes: await db
      .selectFrom("lembretes as l")
      .leftJoin("pacientes as p", "p.id", "l.paciente_id")
      .leftJoin("atendimentos as a", "a.id", "l.atendimento_id")
      .leftJoin("procedimentos as pr", "pr.id", "a.procedimento_id")
      .select([
        "l.id",
        "l.tipo",
        "l.data_prevista",
        "l.paciente_id",
        "p.nome as paciente_nome",
        "p.telefone",
        "p.data_nascimento",
        "a.inicio",
        "pr.nome as procedimento_nome",
      ])
      .where("l.clinica_id", "=", ctx.clinica.id)
      .where("l.status", "=", "pendente")
      .where("l.data_prevista", "<=", adicionarDias(hoje, 7))
      .orderBy("l.data_prevista")
      .limit(LIMITE)
      .execute(),
    modelos: await db
      .selectFrom("modelos_mensagem")
      .select(["tipo", "texto"])
      .where("clinica_id", "=", ctx.clinica.id)
      .execute(),
  }));

  const textoModelo = new Map<TipoLembrete, string>(modelos.map((m) => [m.tipo, m.texto]));

  return lembretes.map((l) => {
    const procedimento = l.procedimento_nome ?? null;
    const inicio = l.inicio ?? null;
    const nome = l.paciente_nome ?? "Paciente";
    const mensagem = preencherMensagem(
      textoModelo.get(l.tipo) ?? MODELOS_PADRAO[l.tipo],
      valoresDoLembrete({
        nomePaciente: nome,
        nomeClinica: ctx.clinica.nome,
        procedimento,
        inicioAtendimento: inicio,
      }),
    );
    return {
      id: l.id,
      tipo: l.tipo,
      dataPrevista: l.data_prevista,
      nomePaciente: nome,
      pacienteId: l.paciente_id,
      motivo: motivoLembrete(
        {
          tipo: l.tipo,
          dataPrevista: l.data_prevista,
          procedimento,
          inicioAtendimento: inicio,
          dataNascimento: l.data_nascimento ?? null,
        },
        hoje,
      ),
      atraso: textoAtraso(l.data_prevista, hoje),
      mensagem,
      linkWhatsApp: linkWhatsApp(l.telefone, mensagem),
      telefoneFormatado: normalizarTelefoneBR(l.telefone) ? formatarTelefone(l.telefone) : null,
    };
  });
}
