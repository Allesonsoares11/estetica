import {
  ArrowLeft,
  Cake,
  CalendarPlus,
  ClipboardList,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BotaoAnonimizar } from "@/components/pacientes/BotaoAnonimizar";
import { BotaoAtivoPaciente } from "@/components/pacientes/BotaoAtivoPaciente";
import { Badge, Card, classesBotao, EmptyState } from "@/components/ui";
import { exigirContexto, permissoes } from "@/lib/contexto";
import { comUsuario } from "@/lib/db";
import { formatarData, formatarDataISO, formatarHora, hojeSP } from "@/lib/datas";
import { formatBRL } from "@/lib/money";
import { diasAteAniversario, idade, rotuloAniversario } from "@/lib/pacientes/aniversario";
import { formatarCPF } from "@/lib/pacientes/cpf";
import { ROTULO_STATUS_ATENDIMENTO, TOM_STATUS_ATENDIMENTO, type StatusAtendimento } from "@/lib/rotulos";
import { formatarTelefone, linkWhatsApp, primeiroNome } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Ficha da paciente" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ salvo?: string }>;
}) {
  const { id } = await params;
  const { salvo } = await searchParams;
  const ctx = await exigirContexto();
  if (!UUID.test(id)) notFound();

  const podeEditar = permissoes.editarPacientes(ctx.papel);
  const podeAgendar = permissoes.agendar(ctx.papel);
  const verValores = permissoes.registrarRecebimento(ctx.papel); // dona e recepção
  const verCPF = ctx.papel !== "profissional";

  type PacienteFicha = {
    id: string;
    nome: string;
    telefone?: string | null;
    email?: string | null;
    cpf?: string | null;
    data_nascimento: string | null;
    observacoes: string | null;
    consentimento_lgpd_em: string | null;
    ativo: boolean;
    created_at: string;
  };
  type AtendimentoFicha = {
    id: string;
    inicio: string;
    status: StatusAtendimento;
    valor_fechado_centavos: number | null;
    procedimento_nome: string;
    profissional_nome: string;
  };
  const [dados, atendimentos, recebimentos] = await comUsuario(ctx.usuario.id, (db) =>
    Promise.all([
      // Dona/recepção leem o cadastro completo; a profissional lê só nome, nascimento e
      // observações (alergias) pela view pacientes_basico — sem CPF, telefone ou e-mail.
      (verValores
        ? db
            .selectFrom("pacientes")
            .select([
              "id",
              "nome",
              "telefone",
              "email",
              "data_nascimento",
              "cpf",
              "observacoes",
              "consentimento_lgpd_em",
              "ativo",
              "created_at",
            ])
            .where("id", "=", id)
            .where("clinica_id", "=", ctx.clinica.id)
            .executeTakeFirst()
        : db
            .selectFrom("pacientes_basico")
            .select(["id", "nome", "data_nascimento", "observacoes", "consentimento_lgpd_em", "ativo", "created_at"])
            .where("id", "=", id)
            .where("clinica_id", "=", ctx.clinica.id)
            .executeTakeFirst()) as Promise<PacienteFicha | undefined>,
      // agenda_itens: a profissional vê só os atendimentos dela, e sem valor.
      db
        .selectFrom("agenda_itens")
        .select(["id", "inicio", "status", "valor_fechado_centavos", "procedimento_nome", "profissional_nome"])
        .where("paciente_id", "=", id)
        .where("clinica_id", "=", ctx.clinica.id)
        .orderBy("inicio", "desc")
        .limit(200)
        .execute() as Promise<AtendimentoFicha[]>,
      verValores
        ? db
            .selectFrom("recebimentos")
            .select("valor_centavos")
            .where("paciente_id", "=", id)
            .where("clinica_id", "=", ctx.clinica.id)
            .execute()
        : Promise.resolve([] as Array<{ valor_centavos: number }>),
    ]),
  );

  if (!dados) notFound();
  const paciente = {
    telefone: null as string | null,
    email: null as string | null,
    cpf: null as string | null,
    ...dados,
  };

  const totalGasto = recebimentos.reduce((s, r) => s + Number(r.valor_centavos), 0);
  const ultimo = atendimentos.find((a) => a.status === "realizado");
  const proximo = proximoAgendado(atendimentos);

  const hoje = hojeSP();
  const anos = idade(paciente.data_nascimento, hoje);
  const aniversario = rotuloAniversario(diasAteAniversario(paciente.data_nascimento, hoje));
  const whatsapp = linkWhatsApp(
    paciente.telefone,
    `Olá, ${primeiroNome(paciente.nome)}! Aqui é da ${ctx.clinica.nome}.`,
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/pacientes" className="inline-flex h-11 items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="size-4" aria-hidden /> Pacientes
      </Link>

      {salvo && (
        <p role="status" className="rounded-[var(--radius-campo)] bg-sucesso-suave px-3 py-2 text-sm text-sucesso">
          Paciente salva.
        </p>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-titulo text-2xl font-semibold tracking-tight text-texto sm:text-3xl">{paciente.nome}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {!paciente.ativo && <Badge tom="neutro">Inativa</Badge>}
            {aniversario && paciente.ativo && (
              <Badge tom="primaria">
                <Cake className="size-3" aria-hidden /> {aniversario}
              </Badge>
            )}
            {anos !== null && <span className="text-sm text-texto-suave">{anos} anos</span>}
          </div>
        </div>
        {podeEditar && (
          <Link
            href={`/pacientes/${paciente.id}/editar`}
            className={classesBotao({ variante: "secundaria" })}
            aria-label="Editar dados da paciente"
          >
            <Pencil className="size-4" aria-hidden /> Editar
          </Link>
        )}
      </div>

      {paciente.observacoes && (
        <div
          role="note"
          className="flex gap-3 rounded-[var(--radius-cartao)] border border-alerta/40 bg-alerta-suave p-4 text-alerta"
        >
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-semibold">Alergias, contraindicações e observações</p>
            <p className="mt-1 text-sm whitespace-pre-wrap text-texto">{paciente.observacoes}</p>
          </div>
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        {podeAgendar && paciente.ativo && (
          <Link href={`/agenda?paciente=${paciente.id}`} className={classesBotao({ tamanho: "lg", bloco: true })}>
            <CalendarPlus className="size-5" aria-hidden /> Agendar
          </Link>
        )}
        {whatsapp ? (
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className={classesBotao({ tamanho: "lg", bloco: true, variante: "secundaria" })}
          >
            <MessageCircle className="size-5 text-sucesso" aria-hidden /> WhatsApp
          </a>
        ) : verValores ? (
          <p className="flex h-12 items-center justify-center rounded-[var(--radius-campo)] bg-superficie-2 px-3 text-sm text-texto-suave">
            Sem telefone válido para WhatsApp
          </p>
        ) : null}
      </div>

      <div className={verValores ? "grid grid-cols-2 gap-2" : "grid gap-2"}>
        <Resumo titulo="Último atendimento" valor={ultimo ? formatarData(ultimo.inicio) : "Nenhum ainda"}>
          {ultimo?.procedimento_nome}
        </Resumo>
        {verValores && (
          <Resumo titulo="Total gasto" valor={formatBRL(totalGasto)} numerico>
            soma do que foi pago
          </Resumo>
        )}
        {proximo && (
          <Resumo titulo="Próximo horário" valor={`${formatarData(proximo.inicio)} às ${formatarHora(proximo.inicio)}`}>
            {proximo.procedimento_nome}
          </Resumo>
        )}
      </div>

      <Card titulo="Dados">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {verValores && (
            <>
              <Dado icone={<Phone className="size-4" aria-hidden />} rotulo="Telefone">
                {paciente.telefone ? formatarTelefone(paciente.telefone) : "Não informado"}
              </Dado>
              <Dado icone={<Mail className="size-4" aria-hidden />} rotulo="E-mail">
                {paciente.email ? <span className="break-all">{paciente.email}</span> : "Não informado"}
              </Dado>
            </>
          )}
          <Dado icone={<Cake className="size-4" aria-hidden />} rotulo="Nascimento">
            {paciente.data_nascimento ? formatarDataISO(paciente.data_nascimento) : "Não informado"}
          </Dado>
          {verCPF && (
            <Dado icone={<ClipboardList className="size-4" aria-hidden />} rotulo="CPF">
              {paciente.cpf ? formatarCPF(paciente.cpf) : "Não informado"}
            </Dado>
          )}
          <Dado
            icone={
              paciente.consentimento_lgpd_em ? (
                <ShieldCheck className="size-4 text-sucesso" aria-hidden />
              ) : (
                <ShieldAlert className="size-4 text-alerta" aria-hidden />
              )
            }
            rotulo="Consentimento LGPD"
            className="sm:col-span-2"
          >
            {paciente.consentimento_lgpd_em
              ? `Paciente autorizou o uso dos dados para atendimento em ${formatarData(paciente.consentimento_lgpd_em)}.`
              : "Ainda não registrado." + (podeEditar ? " Edite o cadastro para registrar." : "")}
          </Dado>
        </dl>
      </Card>

      <Card
        titulo="Histórico de atendimentos"
        descricao={
          ctx.papel === "profissional"
            ? "Mostrando apenas os atendimentos feitos por você."
            : atendimentos.length > 0
              ? `${atendimentos.length} ${atendimentos.length === 1 ? "registro" : "registros"}`
              : undefined
        }
        semPadding
      >
        {atendimentos.length === 0 ? (
          <EmptyState
            icone={ClipboardList}
            titulo={ctx.papel === "profissional" ? "Sem atendimentos com você" : "Nenhum atendimento ainda"}
            descricao={podeAgendar ? "Toque em “Agendar” para marcar o primeiro horário." : undefined}
            className="py-8"
          />
        ) : (
          <ul className="divide-y divide-borda">
            {atendimentos.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-texto">{a.procedimento_nome ?? "Procedimento"}</p>
                  <p className="text-sm text-texto-suave">
                    {formatarData(a.inicio)} às {formatarHora(a.inicio)}
                    {a.profissional_nome ? ` · ${a.profissional_nome}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tom={TOM_STATUS_ATENDIMENTO[a.status]}>{ROTULO_STATUS_ATENDIMENTO[a.status]}</Badge>
                  {verValores && (
                    <span className="text-sm text-texto-suave tabular-nums">
                      {formatBRL(Number(a.valor_fechado_centavos))}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {podeEditar && (
        <div className="space-y-2 pt-2">
          <BotaoAtivoPaciente id={paciente.id} nome={paciente.nome} ativo={paciente.ativo} />
          {ctx.papel === "dona" && !paciente.nome.startsWith("Paciente removida") && (
            <BotaoAnonimizar id={paciente.id} nome={paciente.nome} />
          )}
        </div>
      )}
    </div>
  );
}

/** Próximo atendimento agendado/confirmado a partir de agora (lista vem em ordem decrescente). */
function proximoAgendado<T extends { inicio: string; status: string }>(lista: T[]): T | undefined {
  const agora = Date.now();
  return [...lista]
    .reverse()
    .find((a) => (a.status === "agendado" || a.status === "confirmado") && new Date(a.inicio).getTime() >= agora);
}

function Resumo({
  titulo,
  valor,
  numerico,
  children,
}: {
  titulo: string;
  valor: string;
  numerico?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-[var(--radius-cartao)] border border-borda bg-superficie p-3">
      <p className="text-xs text-texto-suave">{titulo}</p>
      <p className={`mt-0.5 font-semibold text-texto ${numerico ? "tabular-nums" : ""}`}>{valor}</p>
      {children && <p className="truncate text-xs text-texto-suave">{children}</p>}
    </div>
  );
}

function Dado({
  icone,
  rotulo,
  className,
  children,
}: {
  icone: React.ReactNode;
  rotulo: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <dt className="flex items-center gap-1.5 text-texto-suave">
        {icone}
        {rotulo}
      </dt>
      <dd className="mt-0.5 text-texto">{children}</dd>
    </div>
  );
}
