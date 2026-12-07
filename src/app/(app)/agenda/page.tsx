// MÓDULO: Agenda — implementado pelo agente Agenda
import { CalendarDays } from "lucide-react";
import type { NotNull } from "kysely";
import type { Metadata } from "next";
import Link from "next/link";
import { BotaoAgendar } from "@/components/agenda/BotaoAgendar";
import { CartaoAtendimento } from "@/components/agenda/CartaoAtendimento";
import { ListaPendencias } from "@/components/agenda/ListaPendencias";
import { NavegacaoAgenda } from "@/components/agenda/NavegacaoAgenda";
import type { ItemAgenda } from "@/components/agenda/tipos";
import { EmptyState, PageHeader } from "@/components/ui";
import { dataValida, diasDaSemana, podeForcarEncaixe, STATUS_EM_ABERTO } from "@/lib/agenda/regras";
import { hrefAgenda, type VisaoAgenda } from "@/lib/agenda/url";
import { cn } from "@/lib/cn";
import { exigirContexto, permissoes } from "@/lib/contexto";
import { comUsuario, type Banco } from "@/lib/db";
import {
  adicionarDias,
  combinarDataHoraSP,
  dataSP,
  diaDaSemana,
  formatarDataISO,
  formatarHora,
  hojeSP,
  intervaloDoDiaSP,
  primeiraMaiuscula,
} from "@/lib/datas";
import { linkWhatsApp, preencherModelo, primeiroNome } from "@/lib/whatsapp";
import {
  carregarHorario,
  carregarProcedimentos,
  carregarProfissionais,
  paraItemAgenda,
  SELECT_ITEM_AGENDA,
  type LinhaAgenda,
} from "./dados";

export const metadata: Metadata = { title: "Agenda" };

const LIMITE_PENDENCIAS = 10;

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await exigirContexto();
  const sp = await searchParams;
  const hoje = hojeSP();
  const data = typeof sp.data === "string" && dataValida(sp.data) ? sp.data : hoje;
  const visao: VisaoAgenda = sp.visao === "semana" ? "semana" : "dia";
  const ehProfissional = ctx.papel === "profissional";
  const podeAgendar = permissoes.agendar(ctx.papel);

  const dias = visao === "semana" ? diasDaSemana(data) : [data];
  const inicio = intervaloDoDiaSP(dias[0]).inicio;
  const fim = combinarDataHoraSP(adicionarDias(dias[dias.length - 1], 1));
  const agora = new Date();

  // Colunas da view chegam como anuláveis nos tipos gerados; nas linhas da agenda elas sempre vêm.
  const itensDaAgenda = (db: Banco, prof: string | null) => {
    let q = db
      .selectFrom("agenda_itens")
      .select(SELECT_ITEM_AGENDA)
      .where("clinica_id", "=", ctx.clinica.id)
      .$narrowType<{
        id: NotNull;
        inicio: NotNull;
        fim: NotNull;
        status: NotNull;
        paciente_id: NotNull;
        paciente_nome: NotNull;
        procedimento_nome: NotNull;
        profissional_id: NotNull;
        profissional_nome: NotNull;
      }>();
    if (prof) q = q.where("profissional_id", "=", prof);
    return q;
  };

  const { profissionais, prof, linhas, pendencias, totalPendencias, procedimentos, horario, telefone, modelo } =
    await comUsuario(ctx.usuario.id, async (db) => {
      const profissionais = await carregarProfissionais(db, ctx);
      // A profissional só vê a própria agenda (a RLS garante; aqui só refletimos na tela).
      const prof = ehProfissional
        ? ctx.membro.id
        : typeof sp.prof === "string" && profissionais.some((p) => p.id === sp.prof)
          ? sp.prof
          : null;

      const pendentes = itensDaAgenda(db, prof)
        .where("status", "in", [...STATUS_EM_ABERTO])
        .where("fim", "<=", agora.toISOString());
      const [linhas, pendencias, contagem, procedimentos, horario] = await Promise.all([
        itensDaAgenda(db, prof)
          .where("inicio", ">=", inicio.toISOString())
          .where("inicio", "<", fim.toISOString())
          .orderBy("inicio")
          .execute() as Promise<LinhaAgenda[]>,
        pendentes.orderBy("inicio").limit(LIMITE_PENDENCIAS).execute() as Promise<LinhaAgenda[]>,
        pendentes
          .clearSelect()
          .select((eb) => eb.fn.countAll<number>().as("n"))
          .executeTakeFirstOrThrow(),
        podeAgendar ? carregarProcedimentos(db, ctx) : Promise.resolve([]),
        podeAgendar ? carregarHorario(db, ctx) : Promise.resolve(null),
      ]);

      // Botão de WhatsApp no cartão (dona/recepção): telefone + modelo de confirmação da clínica.
      let telefone = new Map<string, string | null>();
      let modelo: { texto: string } | null = null;
      if (podeAgendar && linhas.length) {
        const ids = [...new Set(linhas.map((l) => l.paciente_id))];
        const [tels, mod] = await Promise.all([
          db
            .selectFrom("pacientes")
            .select(["id", "telefone"])
            .where("clinica_id", "=", ctx.clinica.id)
            .where("id", "in", ids)
            .execute(),
          db
            .selectFrom("modelos_mensagem")
            .select("texto")
            .where("clinica_id", "=", ctx.clinica.id)
            .where("tipo", "=", "confirmacao")
            .executeTakeFirst(),
        ]);
        telefone = new Map(tels.map((p) => [p.id, p.telefone]));
        modelo = mod ?? null;
      }
      return {
        profissionais,
        prof,
        linhas,
        pendencias,
        totalPendencias: contagem.n,
        procedimentos,
        horario,
        telefone,
        modelo,
      };
    });

  const itens = linhas.map(paraItemAgenda);
  if (podeAgendar && itens.length) {
    itens.forEach((item, i) => {
      const l = linhas[i];
      const texto =
        modelo && (item.status === "agendado" || item.status === "confirmado")
          ? preencherModelo(modelo.texto, {
              nome: primeiroNome(l.paciente_nome),
              procedimento: l.procedimento_nome,
              data: formatarDataISO(dataSP(l.inicio)),
              hora: formatarHora(l.inicio),
              clinica: ctx.clinica.nome,
            })
          : `Olá, ${primeiroNome(l.paciente_nome)}! Aqui é da ${ctx.clinica.nome}.`;
      item.whatsapp = linkWhatsApp(telefone.get(l.paciente_id), texto);
    });
  }
  const itensPendentes = pendencias.map(paraItemAgenda);
  const mostrarProfissional = !ehProfissional && !prof;

  const botaoAgendar = (rotulo?: string, variante?: "primaria" | "secundaria") =>
    podeAgendar ? (
      <BotaoAgendar
        data={data < hoje ? hoje : data}
        profissionalPadrao={prof}
        procedimentos={procedimentos}
        profissionais={profissionais}
        podeForcar={podeForcarEncaixe(ctx.papel)}
        horario={horario}
        rotulo={rotulo}
        variante={variante}
      />
    ) : undefined;

  return (
    <>
      <PageHeader
        titulo={ehProfissional ? "Minha agenda" : "Agenda"}
        descricao={ehProfissional ? "Seus atendimentos." : "Horários e atendimentos da clínica."}
        acoes={botaoAgendar()}
      />

      <NavegacaoAgenda
        data={data}
        visao={visao}
        prof={prof}
        hoje={hoje}
        profissionais={ehProfissional ? null : profissionais}
      />

      <ListaPendencias itens={itensPendentes} total={totalPendencias} hoje={hoje} />

      {visao === "dia" ? (
        <ListaDoDia
          itens={itens}
          mostrarProfissional={mostrarProfissional}
          acaoVazia={botaoAgendar("Agendar neste dia", "secundaria")}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {dias.map((dia) => (
            <DiaDaSemana
              key={dia}
              dia={dia}
              hoje={hoje}
              itens={itens.filter((i) => dataSP(i.inicio) === dia)}
              mostrarProfissional={mostrarProfissional}
              prof={prof}
            />
          ))}
        </div>
      )}
    </>
  );
}

function ListaDoDia({
  itens,
  mostrarProfissional,
  acaoVazia,
}: {
  itens: ItemAgenda[];
  mostrarProfissional: boolean;
  acaoVazia?: React.ReactNode;
}) {
  if (!itens.length) {
    return (
      <EmptyState
        icone={CalendarDays}
        titulo="Nenhum atendimento neste dia"
        descricao={
          acaoVazia
            ? "Que tal aproveitar para agendar alguém?"
            : "Quando houver atendimentos para você, eles aparecem aqui."
        }
        acao={acaoVazia}
        className="rounded-[var(--radius-cartao)] border border-dashed border-borda bg-superficie"
      />
    );
  }
  const ativos = itens.filter((i) => i.status !== "cancelado").length;
  return (
    <section>
      <p className="mb-2 text-sm text-texto-suave">
        {ativos === 1 ? "1 atendimento" : `${ativos} atendimentos`}
        {itens.length > ativos && ` · ${itens.length - ativos} cancelado${itens.length - ativos > 1 ? "s" : ""}`}
      </p>
      <ul className="space-y-2">
        {itens.map((item) => (
          <li key={item.id}>
            <CartaoAtendimento item={item} mostrarProfissional={mostrarProfissional} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function DiaDaSemana({
  dia,
  hoje,
  itens,
  mostrarProfissional,
  prof,
}: {
  dia: string;
  hoje: string;
  prof: string | null;
  itens: ItemAgenda[];
  mostrarProfissional: boolean;
}) {
  const nome = diaDaSemana(dia);
  return (
    <section
      className={cn(
        "min-w-0 rounded-[var(--radius-cartao)] border bg-superficie-2/50 p-3",
        dia === hoje ? "border-primaria" : "border-borda",
      )}
    >
      <h2 className="mb-2 flex items-baseline justify-between gap-2">
        <Link
          href={hrefAgenda({ data: dia, visao: "dia", prof }, hoje)}
          className="inline-flex min-h-11 items-center font-semibold text-texto hover:underline"
        >
          {primeiraMaiuscula(nome.replace("-feira", ""))}, {formatarDataISO(dia).slice(0, 5)}
        </Link>
        {dia === hoje && <span className="text-xs font-medium text-primaria">Hoje</span>}
      </h2>
      {itens.length ? (
        <ul className="space-y-2">
          {itens.map((item) => (
            <li key={item.id}>
              <CartaoAtendimento item={item} compacto mostrarProfissional={mostrarProfissional} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-2 text-sm text-texto-suave">Sem atendimentos.</p>
      )}
    </section>
  );
}
