// MÓDULO: Lembretes — "Quem chamar hoje" (WhatsApp via link wa.me, enviado pela própria clínica)
import type { Metadata } from "next";
import Link from "next/link";
import { ListaLembretes } from "@/components/lembretes/ListaLembretes";
import { Badge, PageHeader } from "@/components/ui";
import { cn } from "@/lib/cn";
import { exigirPapelPagina } from "@/lib/contexto";
import { hojeSP } from "@/lib/datas";
import { ORDEM_TIPOS } from "@/lib/lembretes/motivo";
import { ROTULO_TIPO_LEMBRETE } from "@/lib/rotulos";
import { carregarLembretes, gerarLembretesDoDia } from "./dados";

export const metadata: Metadata = { title: "Lembretes" };

export default async function Page({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const { aba } = await searchParams;
  const modo = aba === "proximos" ? "proximos" : "hoje";
  // Lembretes usam o telefone das pacientes: só dona e recepção.
  const ctx = await exigirPapelPagina(["dona", "recepcao"]);
  const hoje = hojeSP();
  const podeEditar = true;

  await gerarLembretesDoDia(ctx, hoje);
  const todos = await carregarLembretes(ctx, hoje);

  const deHoje = todos.filter((l) => l.dataPrevista <= hoje);
  const proximos = todos.filter((l) => l.dataPrevista > hoje);
  const atrasados = deHoje.filter((l) => l.atraso).length;
  const itens = modo === "hoje" ? deHoje : proximos;

  const contagemPorTipo = ORDEM_TIPOS.map((tipo) => ({
    tipo,
    total: deHoje.filter((l) => l.tipo === tipo).length,
  })).filter((c) => c.total > 0);

  const abas = [
    { valor: "hoje", rotulo: "Quem chamar hoje", total: deHoje.length, href: "/lembretes" },
    { valor: "proximos", rotulo: "Próximos 7 dias", total: proximos.length, href: "/lembretes?aba=proximos" },
  ] as const;

  return (
    <>
      <PageHeader
        titulo="Lembretes"
        descricao="Toque em “Chamar no WhatsApp”: a mensagem já vai pronta, é só enviar do seu WhatsApp."
      />

      <nav
        aria-label="Abas de lembretes"
        className="mb-4 grid grid-cols-2 gap-1 rounded-[var(--radius-campo)] bg-superficie-2 p-1"
      >
        {abas.map((a) => (
          <Link
            key={a.valor}
            href={a.href}
            aria-current={modo === a.valor ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-campo)] px-2 text-sm font-medium",
              modo === a.valor ? "bg-superficie text-texto shadow-sm" : "text-texto-suave hover:text-texto",
            )}
          >
            {a.rotulo}
            <Badge tom={modo === a.valor ? "primaria" : "neutro"}>{a.total}</Badge>
          </Link>
        ))}
      </nav>

      {modo === "hoje" && deHoje.length > 0 && (
        <div className="mb-5 flex flex-wrap gap-2" aria-label="Resumo de hoje">
          {atrasados > 0 && (
            <Badge tom="alerta">
              {atrasados} atrasado{atrasados > 1 ? "s" : ""}
            </Badge>
          )}
          {contagemPorTipo.map((c) => (
            <Badge key={c.tipo} tom="neutro">
              {ROTULO_TIPO_LEMBRETE[c.tipo]}: {c.total}
            </Badge>
          ))}
        </div>
      )}

      <ListaLembretes key={modo} itens={itens} modo={modo} hoje={hoje} podeEditar={podeEditar} />
    </>
  );
}
