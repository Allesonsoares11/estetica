"use client";

import { HandCoins, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  excluirSaida,
  lancarCompra,
  registrarPagamentoComissao,
} from "@/app/(app)/financeiro/compras-e-comissoes/actions";
import { erroCampo, useAcaoFormulario } from "@/components/agenda/useAcaoFormulario";
import { Button, Input, MoneyInput, Select, Sheet } from "@/components/ui";
import { formatBRL } from "@/lib/money";

function Erro({ estado }: { estado: ReturnType<typeof useAcaoFormulario>["estado"] }) {
  if (!estado || estado.ok) return null;
  return (
    <p role="alert" className="rounded-[var(--radius-campo)] bg-perigo-suave p-3 text-sm text-perigo">
      {estado.erro}
    </p>
  );
}

/** Botão "Lançar compra de insumo" + formulário. */
export function NovaCompra({
  insumos,
  hoje,
}: {
  insumos: Array<{ id: string; nome: string; unidade: string }>;
  hoje: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [versao, setVersao] = useState(0);
  const [insumoId, setInsumoId] = useState("");
  const { estado, pendente, onSubmit, limpar } = useAcaoFormulario(lancarCompra, () => setAberto(false));
  const unidade = insumos.find((i) => i.id === insumoId)?.unidade;
  return (
    <>
      <Button
        tamanho="lg"
        onClick={() => {
          limpar();
          setInsumoId("");
          setVersao((v) => v + 1);
          setAberto(true);
        }}
      >
        <Plus className="size-5" aria-hidden /> Lançar compra de insumo
      </Button>
      <Sheet
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Compra de insumo"
        descricao="Sai do caixa, mas não muda o lucro: o lucro já desconta o insumo usado em cada atendimento."
      >
        <form key={versao} onSubmit={onSubmit} className="space-y-4" noValidate>
          <Select
            name="insumo_id"
            label="Insumo (opcional)"
            placeholder="Outro / vários insumos"
            value={insumoId}
            onChange={(e) => setInsumoId(e.target.value)}
            opcoes={insumos.map((i) => ({ valor: i.id, rotulo: i.nome }))}
            erro={erroCampo(estado, "insumo_id")}
          />
          <Input
            name="descricao"
            label="Descrição"
            maxLength={200}
            placeholder={insumoId ? "Opcional" : "Ex.: reposição de descartáveis"}
            erro={erroCampo(estado, "descricao")}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              name="quantidade"
              label={unidade ? `Quantidade (${unidade})` : "Quantidade"}
              inputMode="decimal"
              erro={erroCampo(estado, "quantidade")}
            />
            <MoneyInput name="valor" label="Valor pago" required erro={erroCampo(estado, "valor")} />
          </div>
          <Input
            name="data_pagamento"
            type="date"
            label="Data do pagamento"
            defaultValue={hoje}
            max={hoje}
            erro={erroCampo(estado, "data_pagamento")}
          />
          {insumoId && (
            <label className="flex min-h-11 items-center gap-3 text-sm text-texto">
              <input type="checkbox" name="atualizar_custo" className="size-5 accent-[var(--primaria)]" />
              Atualizar o custo do insumo com o preço desta compra (vale para os próximos atendimentos)
            </label>
          )}
          <Erro estado={estado} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundaria" tamanho="lg" bloco className="sm:w-auto" onClick={() => setAberto(false)}>
              Voltar
            </Button>
            <Button type="submit" tamanho="lg" bloco className="sm:w-auto" carregando={pendente}>
              Lançar compra
            </Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}

/** "Registrar pagamento" de comissão para uma profissional (valor sugerido = saldo a pagar). */
export function PagarComissao({
  membroId,
  nome,
  saldo,
  hoje,
}: {
  membroId: string;
  nome: string;
  saldo: number;
  hoje: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [versao, setVersao] = useState(0);
  const { estado, pendente, onSubmit, limpar } = useAcaoFormulario(registrarPagamentoComissao, () => setAberto(false));
  return (
    <>
      <Button
        variante={saldo > 0 ? "primaria" : "secundaria"}
        className="min-h-11"
        onClick={() => {
          limpar();
          setVersao((v) => v + 1);
          setAberto(true);
        }}
      >
        <HandCoins className="size-4" aria-hidden /> Registrar pagamento
      </Button>
      <Sheet
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo={`Pagar comissão — ${nome}`}
        descricao="Sai do caixa, mas não muda o lucro: a comissão já foi descontada em cada atendimento."
      >
        <form key={versao} onSubmit={onSubmit} className="space-y-4" noValidate>
          <input type="hidden" name="membro_id" value={membroId} />
          <MoneyInput
            name="valor"
            label="Valor pago"
            required
            valorInicial={saldo > 0 ? saldo : null}
            dica={saldo > 0 ? `Saldo a pagar deste mês: ${formatBRL(saldo)}.` : undefined}
            erro={erroCampo(estado, "valor")}
          />
          <Input
            name="data_pagamento"
            type="date"
            label="Data do pagamento"
            defaultValue={hoje}
            max={hoje}
            erro={erroCampo(estado, "data_pagamento")}
          />
          <Input name="observacoes" label="Observações (opcional)" maxLength={200} />
          <Erro estado={estado} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundaria" tamanho="lg" bloco className="sm:w-auto" onClick={() => setAberto(false)}>
              Voltar
            </Button>
            <Button type="submit" tamanho="lg" bloco className="sm:w-auto" carregando={pendente}>
              Registrar pagamento
            </Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}

/** Excluir um lançamento feito por engano. */
export function ExcluirSaida({ id, descricao }: { id: string; descricao: string }) {
  const { estado, pendente, onSubmit } = useAcaoFormulario(excluirSaida);
  return (
    <form
      onSubmit={(e) => {
        if (!window.confirm(`Excluir "${descricao}"?`)) {
          e.preventDefault();
          return;
        }
        onSubmit(e);
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button
        type="submit"
        variante="fantasma"
        className="min-h-11 min-w-11 px-2 text-perigo"
        carregando={pendente}
        aria-label={`Excluir ${descricao}`}
      >
        <Trash2 className="size-4" aria-hidden /> Excluir
      </Button>
      {estado && !estado.ok && <p className="text-xs text-perigo">{estado.erro}</p>}
    </form>
  );
}
