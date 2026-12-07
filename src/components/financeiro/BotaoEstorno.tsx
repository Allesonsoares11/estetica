"use client";

import { Undo2 } from "lucide-react";
import { useState } from "react";
import { estornarRecebimento } from "@/app/(app)/agenda/actions";
import { erroCampo, useAcaoFormulario } from "@/components/agenda/useAcaoFormulario";
import { Button, Sheet, Textarea } from "@/components/ui";
import { formatBRL } from "@/lib/money";

/** Estornar/excluir um pagamento (só a dona). Pede o motivo, que fica na auditoria. */
export function BotaoEstorno({ id, valor, descricao }: { id: string; valor: number; descricao: string }) {
  const [aberto, setAberto] = useState(false);
  const { estado, pendente, onSubmit, limpar } = useAcaoFormulario(estornarRecebimento, () => setAberto(false));
  return (
    <>
      <Button
        variante="fantasma"
        tamanho="sm"
        className="min-h-11 text-perigo"
        onClick={() => {
          limpar();
          setAberto(true);
        }}
      >
        <Undo2 className="size-4" aria-hidden /> Estornar
      </Button>
      <Sheet
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Estornar pagamento"
        descricao={`${descricao} · ${formatBRL(valor)}. O pagamento sai do caixa e o valor volta a "falta receber".`}
      >
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <input type="hidden" name="id" value={id} />
          <Textarea
            label="Motivo do estorno"
            name="motivo"
            required
            placeholder="Ex.: lançado em dobro, valor errado, devolvido à paciente..."
            erro={erroCampo(estado, "motivo")}
          />
          {estado && !estado.ok && !erroCampo(estado, "motivo") && (
            <p role="alert" className="text-sm text-perigo">
              {estado.erro}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundaria" tamanho="lg" bloco className="sm:w-auto" onClick={() => setAberto(false)}>
              Voltar
            </Button>
            <Button type="submit" variante="perigo" tamanho="lg" bloco className="sm:w-auto" carregando={pendente}>
              Estornar pagamento
            </Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
