import { ArrowLeft, Bell, Clock, MessageCircle, Phone, TrendingUp, User } from "lucide-react";
import type { NotNull } from "kysely";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AcoesStatus } from "@/components/agenda/AcoesStatus";
import { BotaoEditarValor } from "@/components/agenda/BotaoEditarValor";
import { BotaoReagendar } from "@/components/agenda/BotaoReagendar";
import { ReceberEConcluir } from "@/components/agenda/ReceberEConcluir";
import { FormRecebimento } from "@/components/agenda/FormRecebimento";
import { BotaoEstorno } from "@/components/financeiro/BotaoEstorno";
import { Badge, Card, classesBotao } from "@/components/ui";
import { estaPendente, jaComecou, podeForcarEncaixe, resumirRecebimentos } from "@/lib/agenda/regras";
import { hrefAgenda } from "@/lib/agenda/url";
import { exigirContexto, permissoes } from "@/lib/contexto";
import { comUsuario } from "@/lib/db";
import { dataComDiaDaSemana, dataSP, formatarDataISO, formatarHora, hojeSP } from "@/lib/datas";
import { formatBRL } from "@/lib/money";
import {
  ROTULO_FORMA_PAGAMENTO,
  ROTULO_STATUS_ATENDIMENTO,
  ROTULO_STATUS_LEMBRETE,
  ROTULO_TIPO_RECEBIMENTO,
  TOM_STATUS_ATENDIMENTO,
} from "@/lib/rotulos";
import { formatarTelefone, linkWhatsApp, preencherModelo, primeiroNome } from "@/lib/whatsapp";
import { carregarHorario, carregarProcedimentos, carregarProfissionais } from "../dados";

export const metadata: Metadata = { title: "Atendimento" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const ctx = await exigirContexto();
  const podeAgendar = permissoes.agendar(ctx.papel);
  const verRecebimentos = permissoes.registrarRecebimento(ctx.papel);
  const ehDona = permissoes.verFinanceiro(ctx.papel);

  const dados = await comUsuario(ctx.usuario.id, async (db) => {
    // agenda_itens: a profissional só encontra os próprios atendimentos e não recebe o valor.
    const at = await db
      .selectFrom("agenda_itens")
      .select([
        "id",
        "inicio",
        "fim",
        "status",
        "motivo_cancelamento",
        "observacoes",
        "paciente_id",
        "procedimento_id",
        "profissional_id",
        "paciente_nome",
        "procedimento_nome",
        "profissional_nome",
        "profissional_cor",
        "valor_fechado_centavos",
      ])
      .where("id", "=", id)
      .where("clinica_id", "=", ctx.clinica.id)
      .$narrowType<{
        id: NotNull;
        inicio: NotNull;
        fim: NotNull;
        status: NotNull;
        paciente_id: NotNull;
        procedimento_id: NotNull;
        profissional_id: NotNull;
        paciente_nome: NotNull;
        procedimento_nome: NotNull;
        profissional_nome: NotNull;
      }>()
      .executeTakeFirst();
    if (!at) return null;

    // Dados de gestão (telefone, pagamentos, lembretes, preço): só dona e recepção.
    const [contato, recebimentos, lembretes, modelos, procedimentos, profissionais, procAtual, fichaBasica, horario] =
      await Promise.all([
        verRecebimentos
          ? db.selectFrom("pacientes").select("telefone").where("id", "=", at.paciente_id).executeTakeFirst()
          : Promise.resolve(undefined),
        verRecebimentos
          ? db
              .selectFrom("recebimentos")
              .select([
                "id",
                "tipo",
                "forma",
                "parcelas",
                "valor_centavos",
                "taxa_valor_centavos",
                "recebido_em",
                "observacoes",
              ])
              .where("clinica_id", "=", ctx.clinica.id)
              .where("atendimento_id", "=", id)
              .orderBy("recebido_em")
              .orderBy("created_at")
              .execute()
          : Promise.resolve([]),
        verRecebimentos
          ? db
              .selectFrom("lembretes")
              .select(["id", "data_prevista", "status"])
              .where("clinica_id", "=", ctx.clinica.id)
              .where("atendimento_id", "=", id)
              .where("tipo", "=", "retorno")
              .execute()
          : Promise.resolve([]),
        db
          .selectFrom("modelos_mensagem")
          .select(["tipo", "texto"])
          .where("clinica_id", "=", ctx.clinica.id)
          .where("tipo", "in", ["confirmacao", "feedback"])
          .execute(),
        podeAgendar ? carregarProcedimentos(db, ctx) : Promise.resolve([]),
        podeAgendar ? carregarProfissionais(db, ctx) : Promise.resolve([]),
        podeAgendar
          ? db
              .selectFrom("procedimentos")
              .select(["preco_centavos", "duracao_min"])
              .where("id", "=", at.procedimento_id)
              .executeTakeFirst()
          : Promise.resolve(undefined),
        // Alergias/contraindicações: todas que atendem precisam ver.
        db.selectFrom("pacientes_basico").select("observacoes").where("id", "=", at.paciente_id).executeTakeFirst(),
        podeAgendar ? carregarHorario(db, ctx) : Promise.resolve(null),
      ]);
    return {
      at,
      contato,
      recebimentos,
      lembretes,
      modelos,
      procedimentos,
      profissionais,
      procAtual,
      fichaBasica,
      horario,
    };
  });
  if (!dados) notFound();
  const {
    at,
    contato,
    recebimentos,
    lembretes,
    modelos,
    procedimentos,
    profissionais,
    procAtual,
    fichaBasica,
    horario,
  } = dados;

  const paciente = { id: at.paciente_id, nome: at.paciente_nome, telefone: contato?.telefone ?? null };
  const nomeProcedimento = at.procedimento_nome ?? "Procedimento";
  const dia = dataSP(at.inicio);
  const hoje = hojeSP();
  const pendente = estaPendente(at);
  // WhatsApp com o modelo de mensagem da clínica
  const tipoModelo =
    at.status === "realizado"
      ? "feedback"
      : at.status === "agendado" || at.status === "confirmado"
        ? "confirmacao"
        : null;
  const modelo = modelos.find((m) => m.tipo === tipoModelo)?.texto;
  const textoWhats = modelo
    ? preencherModelo(modelo, {
        nome: paciente ? primeiroNome(paciente.nome) : null,
        procedimento: nomeProcedimento,
        data: formatarDataISO(dia),
        hora: formatarHora(at.inicio),
        clinica: ctx.clinica.nome,
      })
    : "";
  const whats = linkWhatsApp(paciente?.telefone, textoWhats);

  // Financeiro (dona e recepção). Profissional: seção inteira some (sem zeros enganosos).
  let resumo: ReturnType<typeof resumirRecebimentos> | null = null;
  const erroFinanceiro = verRecebimentos && at.valor_fechado_centavos === null;
  if (verRecebimentos && !erroFinanceiro) {
    resumo = resumirRecebimentos(at.valor_fechado_centavos ?? 0, recebimentos, at.status);
  }
  const retorno = lembretes.find((l) => l.status !== "ignorado") ?? null;

  // Opções do reagendamento (inclui procedimento/profissional atuais mesmo se inativos)
  const opcoesProcedimentos =
    procAtual && !procedimentos.some((p) => p.id === at.procedimento_id)
      ? [
          ...procedimentos,
          {
            id: at.procedimento_id,
            nome: nomeProcedimento,
            preco_centavos: procAtual.preco_centavos,
            duracao_min: procAtual.duracao_min,
          },
        ]
      : procedimentos;
  const opcoesProfissionais = !profissionais.some((p) => p.id === at.profissional_id)
    ? [...profissionais, { id: at.profissional_id, nome: at.profissional_nome, cor: at.profissional_cor }]
    : profissionais;
  const duracaoAtual = Math.round((new Date(at.fim).getTime() - new Date(at.inicio).getTime()) / 60_000);
  // Realizado/faltou: dados congelados (a dona desfaz para corrigir); cancelado: só reabrindo.
  const podeEditar = podeAgendar && (at.status === "agendado" || at.status === "confirmado") && resumo !== null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link
        href={hrefAgenda({ data: dia, visao: "dia" }, hoje)}
        className={classesBotao({ variante: "fantasma", tamanho: "sm", className: "-ml-2" })}
      >
        <ArrowLeft className="size-4" aria-hidden /> Voltar para a agenda
      </Link>

      <div className="space-y-2">
        <Badge tom={TOM_STATUS_ATENDIMENTO[at.status]} className="text-sm">
          {ROTULO_STATUS_ATENDIMENTO[at.status]}
        </Badge>
        <h1 className="font-titulo text-2xl font-semibold tracking-tight text-texto sm:text-3xl">{nomeProcedimento}</h1>
        <p className="flex items-center gap-2 text-texto">
          <Clock className="size-4 text-texto-suave" aria-hidden />
          {dataComDiaDaSemana(dia)} · {formatarHora(at.inicio)} às {formatarHora(at.fim)}
        </p>
        <p className="flex items-center gap-2 text-texto-suave">
          <span
            aria-hidden
            className="size-3 rounded-full bg-primaria"
            style={at.profissional_cor ? { backgroundColor: at.profissional_cor } : undefined}
          />
          Com {at.profissional_nome ?? "—"}
        </p>
      </div>

      {pendente && (
        <div className="rounded-[var(--radius-cartao)] border border-alerta/40 bg-alerta-suave p-3 text-sm text-texto">
          O horário deste atendimento já passou. Marque se foi <strong>realizado</strong> ou se a paciente{" "}
          <strong>faltou</strong>.
        </div>
      )}

      {at.status === "cancelado" && at.motivo_cancelamento && (
        <div className="rounded-[var(--radius-cartao)] border border-perigo/30 bg-perigo-suave p-3 text-sm text-texto">
          <strong>Motivo do cancelamento:</strong> {at.motivo_cancelamento}
        </div>
      )}

      <Card titulo="Paciente">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primaria-suave text-primaria">
              <User className="size-5" aria-hidden />
            </div>
            <div className="min-w-0">
              <Link
                href={`/pacientes/${at.paciente_id}`}
                className="block truncate font-medium text-texto hover:underline"
              >
                {paciente?.nome ?? "Paciente"}
              </Link>
              {paciente?.telefone && (
                <p className="flex items-center gap-1 text-sm text-texto-suave">
                  <Phone className="size-3.5" aria-hidden /> {formatarTelefone(paciente.telefone)}
                </p>
              )}
            </div>
          </div>
          {whats ? (
            <a
              href={whats}
              target="_blank"
              rel="noopener noreferrer"
              className={classesBotao({
                variante: "secundaria",
                tamanho: "lg",
                bloco: true,
                className: "text-sucesso",
              })}
            >
              <MessageCircle className="size-5" aria-hidden />
              {tipoModelo === "confirmacao"
                ? "Confirmar pelo WhatsApp"
                : tipoModelo === "feedback"
                  ? "Pedir feedback pelo WhatsApp"
                  : "Abrir WhatsApp"}
            </a>
          ) : verRecebimentos ? (
            <p className="text-sm text-texto-suave">Sem telefone válido cadastrado para WhatsApp.</p>
          ) : null}
          {fichaBasica?.observacoes && (
            <p className="rounded-[var(--radius-campo)] border border-alerta/40 bg-alerta-suave p-3 text-sm whitespace-pre-wrap text-texto">
              <strong>Alergias e observações da paciente:</strong> {fichaBasica.observacoes}
            </p>
          )}
          {at.observacoes && (
            <p className="rounded-[var(--radius-campo)] bg-superficie-2 p-3 text-sm text-texto">
              <strong>Observações:</strong> {at.observacoes}
            </p>
          )}
        </div>
      </Card>

      <Card titulo="Situação do atendimento">
        <div className="space-y-3">
          {verRecebimentos &&
            resumo &&
            resumo.falta > 0 &&
            (at.status === "agendado" || at.status === "confirmado") &&
            jaComecou(at.inicio) && <ReceberEConcluir atendimentoId={at.id} falta={resumo.falta} />}
          <AcoesStatus id={at.id} status={at.status} papel={ctx.papel} inicio={at.inicio} />
          {at.status === "realizado" && verRecebimentos && (
            <div className="space-y-1 rounded-[var(--radius-campo)] bg-sucesso-suave p-3 text-sm text-texto">
              <p className="flex items-center gap-2 font-medium">
                <Bell className="size-4 text-sucesso" aria-hidden />
                {retorno
                  ? `Lembrete de retorno para ${formatarDataISO(retorno.data_prevista)} (${ROTULO_STATUS_LEMBRETE[retorno.status].toLowerCase()}).`
                  : "Este procedimento não tem prazo de retorno, então nenhum lembrete foi criado."}
              </p>
              {ehDona && (
                <p className="text-texto-suave">Os custos de insumos e a comissão foram lançados automaticamente.</p>
              )}
              {retorno && (
                <Link href="/lembretes" className="font-medium text-primaria underline">
                  Ver lembretes
                </Link>
              )}
            </div>
          )}
          {ehDona && at.status === "realizado" && resumo && <BotaoEditarValor id={at.id} valor={resumo.valorFechado} />}
          {podeEditar && (
            <BotaoReagendar
              procedimentos={opcoesProcedimentos}
              profissionais={opcoesProfissionais}
              podeForcar={podeForcarEncaixe(ctx.papel)}
              horario={horario}
              inicial={{
                id: at.id,
                paciente: paciente ? { id: paciente.id, nome: paciente.nome, telefone: paciente.telefone } : null,
                procedimentoId: at.procedimento_id,
                profissionalId: at.profissional_id,
                data: dia,
                hora: formatarHora(at.inicio),
                duracao: duracaoAtual,
                valor: resumo?.valorFechado ?? null,
                observacoes: at.observacoes ?? "",
              }}
            />
          )}
        </div>
      </Card>

      {verRecebimentos && (
        <Card
          titulo="Pagamento"
          acoes={
            ehDona ? (
              <Link
                href={`/financeiro/atendimentos/${at.id}`}
                className="flex min-h-11 items-center gap-1 text-sm font-medium text-primaria hover:underline"
              >
                <TrendingUp className="size-4" aria-hidden /> Ver lucro deste atendimento
              </Link>
            ) : undefined
          }
        >
          {erroFinanceiro || !resumo ? (
            <p className="text-sm text-perigo">Não foi possível carregar os pagamentos. Atualize a página.</p>
          ) : (
            <div className="space-y-4">
              <dl className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-[var(--radius-campo)] bg-superficie-2 p-2">
                  <dt className="text-xs text-texto-suave">Valor fechado</dt>
                  <dd className="font-semibold tabular-nums text-texto">{formatBRL(resumo.valorFechado)}</dd>
                </div>
                <div className="rounded-[var(--radius-campo)] bg-sucesso-suave p-2">
                  <dt className="text-xs text-texto-suave">Recebido</dt>
                  <dd className="font-semibold tabular-nums text-sucesso">{formatBRL(resumo.recebido)}</dd>
                </div>
                <div
                  className={
                    resumo.falta > 0
                      ? "rounded-[var(--radius-campo)] bg-alerta-suave p-2"
                      : "rounded-[var(--radius-campo)] bg-superficie-2 p-2"
                  }
                >
                  <dt className="text-xs text-texto-suave">Falta receber</dt>
                  <dd
                    className={
                      resumo.falta > 0
                        ? "font-semibold tabular-nums text-alerta"
                        : "font-semibold tabular-nums text-texto"
                    }
                  >
                    {formatBRL(resumo.falta)}
                  </dd>
                </div>
              </dl>
              {resumo.excedente > 0 && (
                <p className="text-sm text-info">Recebido {formatBRL(resumo.excedente)} a mais que o valor fechado.</p>
              )}
              {(at.status === "cancelado" || at.status === "faltou") && resumo.recebido > 0 && (
                <p className="text-sm text-texto-suave">
                  Atendimento {at.status === "cancelado" ? "cancelado" : "com falta"}: decida com a paciente se o valor
                  pago fica como crédito ou é devolvido.
                </p>
              )}

              {recebimentos.length > 0 ? (
                <ul className="divide-y divide-borda rounded-[var(--radius-campo)] border border-borda">
                  {recebimentos.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="font-medium text-texto">
                          {ROTULO_TIPO_RECEBIMENTO[r.tipo]} · {ROTULO_FORMA_PAGAMENTO[r.forma]}
                          {r.forma === "credito" && r.parcelas > 1 ? ` ${r.parcelas}x` : ""}
                        </p>
                        <p className="text-sm text-texto-suave">
                          {formatarDataISO(r.recebido_em)}
                          {r.observacoes ? ` · ${r.observacoes}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end">
                        <span className="text-right font-semibold tabular-nums text-texto">
                          {formatBRL(r.valor_centavos)}
                        </span>
                        {r.taxa_valor_centavos > 0 && (
                          <span className="text-xs text-texto-suave tabular-nums">
                            taxa {formatBRL(r.taxa_valor_centavos)}
                          </span>
                        )}
                        {ehDona && (
                          <BotaoEstorno
                            id={r.id}
                            valor={r.valor_centavos}
                            descricao={`${ROTULO_TIPO_RECEBIMENTO[r.tipo]} · ${ROTULO_FORMA_PAGAMENTO[r.forma]}`}
                          />
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-texto-suave">Nenhum pagamento registrado ainda.</p>
              )}

              {at.status !== "cancelado" && at.status !== "faltou" && resumo.falta > 0 && (
                <FormRecebimento
                  atendimentoId={at.id}
                  falta={resumo.falta}
                  hoje={hoje}
                  tipoSugerido={
                    resumo.recebido === 0 && (at.status === "agendado" || at.status === "confirmado") && !pendente
                      ? "sinal"
                      : resumo.recebido > 0 && resumo.falta > 0 && at.status !== "realizado"
                        ? "parcela"
                        : "quitacao"
                  }
                />
              )}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
