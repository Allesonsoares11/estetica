import { ChevronRight, MessageCircle } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatarHora } from "@/lib/datas";
import { ROTULO_STATUS_ATENDIMENTO, TOM_STATUS_ATENDIMENTO } from "@/lib/rotulos";
import type { ItemAgenda } from "./tipos";

/**
 * Um atendimento na lista da agenda. A faixa colorida à esquerda é a cor da profissional.
 * Dona/recepção veem o botão de WhatsApp direto no cartão (mensagem de confirmação pronta).
 */
export function CartaoAtendimento({
  item,
  compacto,
  mostrarProfissional = true,
}: {
  item: ItemAgenda;
  compacto?: boolean;
  mostrarProfissional?: boolean;
}) {
  const inativo = item.status === "cancelado" || item.status === "faltou";
  return (
    <div
      className={cn(
        "flex min-w-0 items-stretch overflow-hidden rounded-[var(--radius-cartao)] border border-borda bg-superficie shadow-sm",
        inativo && "opacity-60",
      )}
    >
      <Link
        href={`/agenda/${item.id}`}
        className={cn(
          "group flex min-w-0 flex-1 items-stretch gap-3 transition-colors hover:bg-superficie-2",
          "focus-visible:outline-2 focus-visible:outline-primaria",
          compacto ? "min-h-14 p-2.5" : "min-h-[72px] p-3",
        )}
      >
        <span
          aria-hidden
          className="w-1.5 shrink-0 rounded-full bg-primaria"
          style={item.cor ? { backgroundColor: item.cor } : undefined}
        />
        <div className={cn("shrink-0 tabular-nums", compacto ? "w-11 text-sm" : "w-14")}>
          <p className="font-semibold text-texto">{formatarHora(item.inicio)}</p>
          <p className="text-xs text-texto-suave">{formatarHora(item.fim)}</p>
        </div>
        <div className="min-w-0 flex-1">
          <p className={cn("truncate font-medium text-texto", item.status === "cancelado" && "line-through")}>
            {item.paciente}
          </p>
          <p className="truncate text-sm text-texto-suave">
            {item.procedimento}
            {mostrarProfissional && <> · {item.profissional}</>}
          </p>
          <Badge tom={TOM_STATUS_ATENDIMENTO[item.status]} className="mt-1">
            {ROTULO_STATUS_ATENDIMENTO[item.status]}
          </Badge>
        </div>
        {!item.whatsapp && (
          <ChevronRight className="size-5 shrink-0 self-center text-texto-suave group-hover:text-texto" aria-hidden />
        )}
      </Link>
      {item.whatsapp && !inativo && (
        <a
          href={item.whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Abrir WhatsApp de ${item.paciente}`}
          title="WhatsApp"
          className="flex w-12 shrink-0 items-center justify-center border-l border-borda text-sucesso hover:bg-sucesso-suave"
        >
          <MessageCircle className="size-5" aria-hidden />
        </a>
      )}
    </div>
  );
}
