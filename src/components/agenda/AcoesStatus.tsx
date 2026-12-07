"use client";

import { Ban, Check, CheckCheck, RotateCcw, UserX } from "lucide-react";
import { useState, type ReactNode } from "react";
import { mudarStatus } from "@/app/(app)/agenda/actions";
import { Button, Sheet, Textarea } from "@/components/ui";
import type { VarianteBotao } from "@/components/ui/Button";
import { ehDesfazer, transicoesPermitidas } from "@/lib/agenda/regras";
import type { Papel } from "@/lib/permissoes";
import type { StatusAtendimento } from "@/lib/rotulos";
import { erroCampo, useAcaoFormulario } from "./useAcaoFormulario";

function rotuloAcao(
  de: StatusAtendimento,
  para: StatusAtendimento,
): { texto: string; icone: ReactNode; variante: VarianteBotao } {
  if (ehDesfazer(de, para)) {
    return {
      texto: para === "agendado" ? "Reabrir atendimento" : "Desfazer (voltar para confirmado)",
      icone: <RotateCcw className="size-4" aria-hidden />,
      variante: "fantasma",
    };
  }
  switch (para) {
    case "confirmado":
      return { texto: "Paciente confirmou", icone: <Check className="size-4" aria-hidden />, variante: "secundaria" };
    case "realizado":
      return {
        texto: "Atendimento realizado",
        icone: <CheckCheck className="size-4" aria-hidden />,
        variante: "primaria",
      };
    case "faltou":
      return { texto: "Paciente faltou", icone: <UserX className="size-4" aria-hidden />, variante: "secundaria" };
    case "cancelado":
      return { texto: "Cancelar atendimento", icone: <Ban className="size-4" aria-hidden />, variante: "fantasma" };
    default:
      return { texto: para, icone: null, variante: "secundaria" };
  }
}

/** Botões de mudança de status (só os permitidos para o status atual e o papel). */
export function AcoesStatus({
  id,
  status,
  papel,
  inicio,
}: {
  id: string;
  status: StatusAtendimento;
  papel: Papel;
  /** Início do atendimento: "realizado" só aparece depois que o horário começou. */
  inicio: string;
}) {
  const [cancelando, setCancelando] = useState(false);
  const acao = useAcaoFormulario(mudarStatus);
  const cancelar = useAcaoFormulario(mudarStatus, () => setCancelando(false));
  const opcoes = transicoesPermitidas(status, papel, { inicio });
  const aguardandoHorario = (status === "agendado" || status === "confirmado") && !opcoes.includes("realizado");
  if (!opcoes.length) return null;

  const principais = opcoes.filter((p) => p !== "cancelado");
  return (
    <div className="space-y-2">
      <form onSubmit={acao.onSubmit} className="grid gap-2 sm:grid-cols-2">
        <input type="hidden" name="id" value={id} />
        {principais.map((para) => {
          const r = rotuloAcao(status, para);
          return (
            <Button
              key={para}
              type="submit"
              name="status"
              value={para}
              variante={r.variante}
              tamanho="lg"
              bloco
              disabled={acao.pendente}
              className={para === "realizado" ? "sm:col-span-2" : undefined}
            >
              {r.icone} {r.texto}
            </Button>
          );
        })}
        {opcoes.includes("cancelado") && (
          <Button
            variante="fantasma"
            tamanho="lg"
            bloco
            className="text-perigo sm:col-span-2"
            onClick={() => setCancelando(true)}
          >
            <Ban className="size-4" aria-hidden /> Cancelar atendimento
          </Button>
        )}
      </form>
      {aguardandoHorario && (
        <p className="text-sm text-texto-suave">
          &quot;Atendimento realizado&quot; e &quot;Paciente faltou&quot; aparecem quando chegar o horário do
          atendimento.
        </p>
      )}
      {acao.pendente && <p className="text-sm text-texto-suave">Salvando...</p>}
      {acao.estado && !acao.estado.ok && (
        <p role="alert" className="text-sm text-perigo">
          {acao.estado.erro}
        </p>
      )}

      <Sheet
        aberto={cancelando}
        aoFechar={() => setCancelando(false)}
        titulo="Cancelar atendimento"
        descricao="O atendimento não é apagado: ele fica no histórico como cancelado."
      >
        <form onSubmit={cancelar.onSubmit} className="space-y-4">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value="cancelado" />
          <Textarea
            label="Motivo do cancelamento"
            name="motivo"
            required
            placeholder="Ex.: paciente pediu para remarcar, imprevisto..."
            erro={erroCampo(cancelar.estado, "motivo")}
          />
          {cancelar.estado && !cancelar.estado.ok && !erroCampo(cancelar.estado, "motivo") && (
            <p className="text-sm text-perigo">{cancelar.estado.erro}</p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundaria" tamanho="lg" bloco className="sm:w-auto" onClick={() => setCancelando(false)}>
              Voltar
            </Button>
            <Button
              type="submit"
              variante="perigo"
              tamanho="lg"
              bloco
              className="sm:w-auto"
              carregando={cancelar.pendente}
            >
              Confirmar cancelamento
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
