// MÓDULO: Painel — implementado pelo agente Financeiro/Painel
import { Bell, CalendarClock, CalendarDays } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AgendaHoje } from "@/components/painel/AgendaHoje";
import { NumerosDoMes } from "@/components/painel/NumerosDoMes";
import { PageHeader } from "@/components/ui";
import { exigirContexto, permissoes } from "@/lib/contexto";
import { dataComDiaDaSemana, formatarHora, hojeSP } from "@/lib/datas";
import { comUsuario } from "@/lib/db";
import { carregarNumerosPainel } from "@/lib/financeiro/dados";
import { mesAtual } from "@/lib/financeiro/meses";
import { gerarLembretesDoDia } from "./lembretes/dados";
import { carregarAgendaDoDia, carregarPrimeirosPassos, contarLembretes, momentoAtual } from "./_painel/dados";
import { PrimeirosPassos } from "@/components/painel/PrimeirosPassos";

export const metadata: Metadata = { title: "Início" };

function Contador({
  titulo,
  valor,
  detalhe,
  icone,
  href,
}: {
  titulo: string;
  valor: number;
  detalhe: string;
  icone: React.ReactNode;
  href?: string;
}) {
  const corpo = (
    <>
      <div className="flex items-center gap-2 text-sm font-medium text-texto-suave">
        {icone}
        {titulo}
      </div>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{valor}</p>
      <p className="mt-1 text-xs text-texto-suave">{detalhe}</p>
    </>
  );
  const classe = "block rounded-[var(--radius-cartao)] border border-borda bg-superficie p-4 shadow-sm";
  return href ? (
    <Link href={href} className={`${classe} hover:bg-superficie-2`}>
      {corpo}
    </Link>
  ) : (
    <div className={classe}>{corpo}</div>
  );
}

const AVISOS: Record<string, string> = {
  dona: "Essa área é só da dona da clínica.",
  restrito: "Essa área não está disponível para o seu perfil. Se precisar, fale com a dona da clínica.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ aviso?: string | string[] }> }) {
  const ctx = await exigirContexto();
  const avisoParam = (await searchParams).aviso;
  const aviso = typeof avisoParam === "string" ? AVISOS[avisoParam] : undefined;
  const hoje = hojeSP();
  const agora = momentoAtual();
  const mes = mesAtual();
  const verFinanceiro = permissoes.verFinanceiro(ctx.papel);

  // Gera os lembretes do dia antes de contar (idempotente; mesma rotina da tela de Lembretes),
  // para o contador do Início não ficar desatualizado.
  if (ctx.papel !== "profissional") await gerarLembretesDoDia(ctx, hoje);
  const [agenda, lembretes, numeros, passos] = await comUsuario(ctx.usuario.id, (db) =>
    Promise.all([
      carregarAgendaDoDia(db, ctx, hoje),
      ctx.papel === "profissional" ? Promise.resolve(null) : contarLembretes(db, ctx.clinica.id, hoje),
      verFinanceiro ? carregarNumerosPainel(db, ctx.clinica.id, mes) : Promise.resolve(null),
      ctx.papel === "dona" ? carregarPrimeirosPassos(db, ctx.clinica.id) : Promise.resolve(null),
    ]),
  );
  const proximos = agenda.filter(
    (a) => new Date(a.inicio).getTime() >= agora && (a.status === "agendado" || a.status === "confirmado"),
  );
  const primeiroNome = ctx.membro.nome.split(" ")[0];

  return (
    <>
      <PageHeader titulo={`Olá, ${primeiroNome}!`} descricao={dataComDiaDaSemana(hoje)} />

      {aviso && (
        <p
          role="alert"
          className="mb-4 rounded-[var(--radius-campo)] border border-alerta/40 bg-alerta-suave p-3 text-sm text-texto"
        >
          {aviso}
        </p>
      )}

      {passos && <PrimeirosPassos passos={passos} />}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Contador
          titulo={ctx.papel === "profissional" ? "Seus atendimentos hoje" : "Atendimentos hoje"}
          valor={agenda.length}
          detalhe={`${agenda.filter((a) => a.status === "realizado").length} já realizados`}
          icone={<CalendarDays className="size-4" aria-hidden />}
          href="/agenda"
        />
        <Contador
          titulo="Próximos"
          valor={proximos.length}
          detalhe={
            proximos[0]
              ? `Próximo às ${formatarHora(proximos[0].inicio)} · ${proximos[0].paciente?.nome ?? ""}`
              : "Nenhum atendimento pela frente hoje"
          }
          icone={<CalendarClock className="size-4" aria-hidden />}
          href="/agenda"
        />
        {lembretes && (
          <Contador
            titulo="Lembretes de hoje"
            valor={lembretes.hoje}
            detalhe={
              lembretes.atrasados > 0
                ? `+ ${lembretes.atrasados} ${lembretes.atrasados === 1 ? "atrasado" : "atrasados"} · toque para ver`
                : "Toque para ver e enviar pelo WhatsApp"
            }
            icone={<Bell className="size-4" aria-hidden />}
            href="/lembretes"
          />
        )}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[2fr_3fr]">
        <AgendaHoje atendimentos={agenda} agora={agora} mostrarProfissional={ctx.papel !== "profissional"} />
        {numeros && (
          <NumerosDoMes mes={mes} competencia={numeros.competencia} caixa={numeros.caixa} aReceber={numeros.aReceber} />
        )}
      </div>
    </>
  );
}
