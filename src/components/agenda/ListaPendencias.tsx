"use client";

import { AlertTriangle, Check, UserX } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { mudarStatus } from "@/app/(app)/agenda/actions";
import { SubmitButton } from "@/components/ui";
import { dataSP, formatarData, formatarHora } from "@/lib/datas";
import type { ItemAgenda } from "./tipos";

function LinhaPendencia({ item, hoje }: { item: ItemAgenda; hoje: string }) {
  const [estado, acao] = useActionState(mudarStatus, null);
  const quando =
    dataSP(item.inicio) === hoje
      ? `Hoje, ${formatarHora(item.inicio)}`
      : `${formatarData(item.inicio).slice(0, 5)}, ${formatarHora(item.inicio)}`;
  return (
    <li className="space-y-2 py-3 first:pt-0 last:pb-0">
      <Link href={`/agenda/${item.id}`} className="block min-w-0 hover:underline">
        <p className="truncate font-medium text-texto">{item.paciente}</p>
        <p className="truncate text-sm text-texto-suave">
          {quando} · {item.procedimento} · {item.profissional}
        </p>
      </Link>
      <form action={acao} className="grid grid-cols-2 gap-2">
        <input type="hidden" name="id" value={item.id} />
        <SubmitButton name="status" value="realizado" variante="secundaria" className="text-sucesso">
          <Check className="size-4" aria-hidden /> Realizado
        </SubmitButton>
        <SubmitButton name="status" value="faltou" variante="secundaria" className="text-alerta">
          <UserX className="size-4" aria-hidden /> Faltou
        </SubmitButton>
      </form>
      {estado && !estado.ok && <p className="text-sm text-perigo">{estado.erro}</p>}
    </li>
  );
}

/** Atendimentos cujo horário já passou e ainda estão agendados/confirmados. */
export function ListaPendencias({ itens, total, hoje }: { itens: ItemAgenda[]; total: number; hoje: string }) {
  if (!itens.length) return null;
  return (
    <section
      className="mb-5 rounded-[var(--radius-cartao)] border border-alerta/40 bg-alerta-suave p-4"
      aria-labelledby="titulo-pendencias"
    >
      <div className="mb-3 flex items-start gap-2">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-alerta" aria-hidden />
        <div>
          <h2 id="titulo-pendencias" className="font-semibold text-texto">
            {total === 1 ? "1 atendimento sem resultado" : `${total} atendimentos sem resultado`}
          </h2>
          <p className="text-sm text-texto-suave">O horário já passou. Marque como realizado ou faltou.</p>
        </div>
      </div>
      <ul className="divide-y divide-alerta/20 rounded-[var(--radius-campo)] bg-superficie p-3">
        {itens.map((item) => (
          <LinhaPendencia key={item.id} item={item} hoje={hoje} />
        ))}
      </ul>
      {total > itens.length && (
        <p className="mt-2 text-sm text-texto-suave">
          Mostrando os {itens.length} mais antigos. Resolva estes para ver os demais.
        </p>
      )}
    </section>
  );
}
