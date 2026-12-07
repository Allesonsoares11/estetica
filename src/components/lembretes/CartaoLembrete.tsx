"use client";

import { Check, MessageCircle, PhoneOff, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button } from "@/components/ui";
import { ROTULO_TIPO_LEMBRETE } from "@/lib/rotulos";
import type { ItemLembreteView } from "./tipos";

export function CartaoLembrete({
  item,
  podeEditar,
  mostrarTipo,
  ocupado,
  aoResolver,
}: {
  item: ItemLembreteView;
  podeEditar: boolean;
  /** Mostra o tipo como etiqueta (na aba "Próximos 7 dias", que agrupa por data). */
  mostrarTipo?: boolean;
  ocupado: boolean;
  aoResolver: (status: "feito" | "ignorado") => void;
}) {
  // Depois de abrir o WhatsApp, perguntamos se deu certo em vez de marcar sozinho.
  const [perguntando, setPerguntando] = useState(false);

  return (
    <li className="rounded-[var(--radius-cartao)] border border-borda bg-superficie p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={`/pacientes/${item.pacienteId}`}
            className="flex min-h-11 items-center truncate text-base font-semibold text-texto hover:underline"
          >
            {item.nomePaciente}
          </Link>
          <p className="mt-0.5 text-sm text-texto-suave">{item.motivo}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {item.atraso && <Badge tom="alerta">{item.atraso}</Badge>}
          {mostrarTipo && <Badge tom="primaria">{ROTULO_TIPO_LEMBRETE[item.tipo]}</Badge>}
        </div>
      </div>

      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-texto-suave select-none">Ver mensagem</summary>
        <p className="mt-2 rounded-[var(--radius-campo)] bg-superficie-2 p-3 whitespace-pre-line text-texto">
          {item.mensagem}
        </p>
      </details>

      <div className="mt-3 space-y-2">
        {item.linkWhatsApp ? (
          <a
            href={item.linkWhatsApp}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setPerguntando(true)}
            className={
              "inline-flex h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-campo)] bg-sucesso px-5 " +
              "text-base font-semibold text-white transition-opacity select-none hover:opacity-90 " +
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sucesso"
            }
          >
            <MessageCircle className="size-5" aria-hidden />
            Chamar no WhatsApp
          </a>
        ) : (
          <div className="flex items-center gap-2 rounded-[var(--radius-campo)] bg-superficie-2 p-3 text-sm text-texto-suave">
            <PhoneOff className="size-4 shrink-0" aria-hidden />
            <span>
              Sem telefone válido.{" "}
              {podeEditar && (
                <Link
                  href={`/pacientes/${item.pacienteId}`}
                  className="inline-flex min-h-11 items-center font-medium text-primaria underline"
                >
                  Cadastrar telefone
                </Link>
              )}
            </span>
          </div>
        )}

        {podeEditar &&
          (perguntando ? (
            <div className="rounded-[var(--radius-campo)] border border-borda bg-primaria-suave p-3" role="status">
              <p className="text-sm font-medium text-texto">Conseguiu enviar a mensagem?</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button carregando={ocupado} onClick={() => aoResolver("feito")}>
                  <Check className="size-4" aria-hidden />
                  Sim, enviei
                </Button>
                <Button variante="secundaria" disabled={ocupado} onClick={() => setPerguntando(false)}>
                  Ainda não
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button variante="secundaria" carregando={ocupado} onClick={() => aoResolver("feito")}>
                <Check className="size-4" aria-hidden />
                Feito
              </Button>
              <Button variante="fantasma" disabled={ocupado} onClick={() => aoResolver("ignorado")}>
                <X className="size-4" aria-hidden />
                Ignorar
              </Button>
            </div>
          ))}
      </div>
    </li>
  );
}
