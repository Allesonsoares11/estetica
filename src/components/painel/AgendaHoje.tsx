import { CalendarDays } from "lucide-react";
import Link from "next/link";
import type { AtendimentoDoDia } from "@/app/(app)/_painel/dados";
import { Badge, Card, EmptyState, classesBotao } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatarHora } from "@/lib/datas";
import { ROTULO_STATUS_ATENDIMENTO, TOM_STATUS_ATENDIMENTO } from "@/lib/rotulos";

/** Lista "Hoje": atendimentos do dia, destacando os que ainda vão acontecer. Sem valores. */
export function AgendaHoje({
  atendimentos,
  agora,
  mostrarProfissional,
}: {
  atendimentos: AtendimentoDoDia[];
  agora: number;
  mostrarProfissional: boolean;
}) {
  return (
    <Card
      titulo="Hoje"
      acoes={
        <Link href="/agenda" className={classesBotao({ variante: "fantasma", tamanho: "sm" })}>
          Ver agenda
        </Link>
      }
      semPadding
    >
      {atendimentos.length === 0 ? (
        <EmptyState icone={CalendarDays} titulo="Nenhum atendimento hoje" className="py-8" />
      ) : (
        <ul className="divide-y divide-borda">
          {atendimentos.map((a) => {
            const passou = new Date(a.fim).getTime() < agora;
            return (
              <li key={a.id} className={cn("flex items-center gap-3 px-4 py-3", passou && "opacity-60")}>
                <span className="w-12 shrink-0 text-sm font-semibold tabular-nums">{formatarHora(a.inicio)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{a.paciente?.nome ?? "Paciente"}</p>
                  <p className="truncate text-xs text-texto-suave">
                    {a.procedimento?.nome ?? ""}
                    {mostrarProfissional && a.profissional ? ` · ${a.profissional.nome}` : ""}
                  </p>
                </div>
                <Badge tom={TOM_STATUS_ATENDIMENTO[a.status]}>{ROTULO_STATUS_ATENDIMENTO[a.status]}</Badge>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
