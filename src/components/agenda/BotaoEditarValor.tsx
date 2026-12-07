"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { alterarValorRealizado } from "@/app/(app)/agenda/actions";
import { Button, MoneyInput, Sheet } from "@/components/ui";
import { erroCampo, useAcaoFormulario } from "./useAcaoFormulario";

/** Só a dona: corrige o valor de um atendimento já realizado (recalcula comissão e imposto). */
export function BotaoEditarValor({ id, valor }: { id: string; valor: number }) {
  const [aberto, setAberto] = useState(false);
  const { estado, pendente, onSubmit, limpar } = useAcaoFormulario(alterarValorRealizado, () => setAberto(false));
  return (
    <>
      <Button
        variante="secundaria"
        tamanho="lg"
        bloco
        onClick={() => {
          limpar();
          setAberto(true);
        }}
      >
        <Pencil className="size-4" aria-hidden /> Corrigir valor fechado
      </Button>
      <Sheet
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Corrigir valor fechado"
        descricao="Só a comissão e o imposto deste atendimento são recalculados (com os percentuais do dia em que ele foi realizado)."
      >
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <input type="hidden" name="id" value={id} />
          <MoneyInput
            label="Valor fechado"
            name="valor"
            required
            valorInicial={valor}
            erro={erroCampo(estado, "valor")}
          />
          {estado && !estado.ok && !erroCampo(estado, "valor") && (
            <p role="alert" className="text-sm text-perigo">
              {estado.erro}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundaria" tamanho="lg" bloco className="sm:w-auto" onClick={() => setAberto(false)}>
              Voltar
            </Button>
            <Button type="submit" tamanho="lg" bloco className="sm:w-auto" carregando={pendente}>
              Salvar valor
            </Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
