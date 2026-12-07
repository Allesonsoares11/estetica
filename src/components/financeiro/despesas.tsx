"use client";

import { Check, Pencil, Plus, Repeat, Trash2, Undo2 } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import {
  alternarPagamento,
  excluirDespesa,
  lancarRecorrentes,
  salvarDespesa,
} from "@/app/(app)/financeiro/despesas/actions";
import { Button, Input, Modal, MoneyInput, Select, SubmitButton } from "@/components/ui";
import type { ResultadoAcao } from "@/lib/acoes";
import { opcoesDe, ROTULO_CATEGORIA_DESPESA, type CategoriaDespesa } from "@/lib/rotulos";

export type DespesaForm = {
  id: string;
  categoria: CategoriaDespesa;
  descricao: string;
  valor_centavos: number;
  competencia: string;
  vencimento: string | null;
  pago_em: string | null;
  recorrente: boolean;
};

function Mensagem({ estado }: { estado: ResultadoAcao | null }) {
  if (!estado) return null;
  return (
    <p role="status" className={estado.ok ? "text-sm text-sucesso" : "text-sm text-perigo"}>
      {estado.ok ? estado.mensagem : estado.erro}
    </p>
  );
}

function Formulario({
  despesa,
  mes,
  hoje,
  aoSalvar,
}: {
  despesa?: DespesaForm;
  mes: string;
  hoje: string;
  aoSalvar: () => void;
}) {
  const [estado, acao] = useActionState(salvarDespesa, null);
  const [pago, setPago] = useState(Boolean(despesa?.pago_em));
  const campos = estado && !estado.ok ? (estado.campos ?? {}) : {};

  useEffect(() => {
    if (estado?.ok) aoSalvar();
  }, [estado, aoSalvar]);

  return (
    <form action={acao} className="space-y-4">
      {despesa && <input type="hidden" name="id" value={despesa.id} />}
      <Select
        name="categoria"
        label="Categoria"
        required
        placeholder="Selecione..."
        opcoes={opcoesDe(ROTULO_CATEGORIA_DESPESA)}
        defaultValue={despesa?.categoria ?? ""}
        erro={campos.categoria}
      />
      <Input
        name="descricao"
        label="Descrição"
        required
        maxLength={200}
        defaultValue={despesa?.descricao}
        erro={campos.descricao}
      />
      <MoneyInput
        name="valor"
        label="Valor"
        required
        valorInicial={despesa?.valor_centavos ?? null}
        erro={campos.valor}
      />
      <div className="grid grid-cols-2 gap-3">
        <Input
          name="competencia"
          type="month"
          label="Mês da despesa"
          required
          defaultValue={despesa?.competencia.slice(0, 7) ?? mes}
          erro={campos.competencia}
          dica="Em que mês ela conta no lucro"
        />
        <Input
          name="vencimento"
          type="date"
          label="Vencimento"
          defaultValue={despesa?.vencimento ?? ""}
          erro={campos.vencimento}
        />
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          name="pago"
          checked={pago}
          onChange={(e) => setPago(e.target.checked)}
          className="size-5 accent-primaria"
        />
        Já foi paga
      </label>
      {pago && (
        <Input
          name="pago_em"
          type="date"
          label="Paga em"
          required
          defaultValue={despesa?.pago_em ?? hoje}
          erro={campos.pago_em}
        />
      )}
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          name="recorrente"
          defaultChecked={despesa?.recorrente ?? false}
          className="size-5 accent-primaria"
        />
        Repete todo mês (aluguel, salário, contas...)
      </label>
      <Mensagem estado={estado && !estado.ok ? estado : null} />
      <SubmitButton bloco>{despesa ? "Salvar alterações" : "Lançar despesa"}</SubmitButton>
    </form>
  );
}

export function NovaDespesa({ mes, hoje }: { mes: string; hoje: string }) {
  const [aberto, setAberto] = useState(false);
  const [chave, setChave] = useState(0);
  return (
    <>
      <Button
        onClick={() => {
          setChave((k) => k + 1);
          setAberto(true);
        }}
      >
        <Plus className="size-4" /> Nova despesa
      </Button>
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo="Nova despesa">
        <Formulario key={chave} mes={mes} hoje={hoje} aoSalvar={() => setAberto(false)} />
      </Modal>
    </>
  );
}

export function LancarRecorrentes({ mes }: { mes: string }) {
  const [estado, acao] = useActionState(lancarRecorrentes, null);
  return (
    <form action={acao} className="flex flex-col items-start gap-1">
      <input type="hidden" name="mes" value={mes} />
      <SubmitButton variante="secundaria">
        <Repeat className="size-4" /> Lançar recorrentes do mês
      </SubmitButton>
      <Mensagem estado={estado} />
    </form>
  );
}

export function AcoesDespesa({ despesa, mes, hoje }: { despesa: DespesaForm; mes: string; hoje: string }) {
  const [editando, setEditando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [estadoPg, acaoPg] = useActionState(alternarPagamento, null);
  const [estadoEx, acaoEx] = useActionState(excluirDespesa, null);
  const erro = [estadoPg, estadoEx].find((e) => e && !e.ok);

  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      <form action={acaoPg}>
        <input type="hidden" name="id" value={despesa.id} />
        {despesa.pago_em ? (
          <>
            <input type="hidden" name="pagar" value="nao" />
            <SubmitButton variante="fantasma" tamanho="sm">
              <Undo2 className="size-4" aria-hidden /> Desfazer pagamento
            </SubmitButton>
          </>
        ) : (
          <>
            <input type="hidden" name="pago_em" value={hoje} />
            <SubmitButton variante="secundaria" tamanho="sm">
              <Check className="size-4" /> Paguei
            </SubmitButton>
          </>
        )}
      </form>
      <Button variante="fantasma" tamanho="sm" aria-label="Editar" title="Editar" onClick={() => setEditando(true)}>
        <Pencil className="size-4" />
      </Button>
      <Button
        variante="fantasma"
        tamanho="sm"
        aria-label="Excluir"
        title="Excluir"
        onClick={() => setConfirmando(true)}
      >
        <Trash2 className="size-4" />
      </Button>
      {erro && <Mensagem estado={erro} />}

      <Modal aberto={editando} aoFechar={() => setEditando(false)} titulo="Editar despesa">
        {editando && <Formulario despesa={despesa} mes={mes} hoje={hoje} aoSalvar={() => setEditando(false)} />}
      </Modal>
      <Modal
        aberto={confirmando}
        aoFechar={() => setConfirmando(false)}
        titulo="Excluir despesa?"
        descricao={`"${despesa.descricao}" será apagada e sai das contas do mês.`}
      >
        <form action={acaoEx} className="flex gap-2">
          <input type="hidden" name="id" value={despesa.id} />
          <Button variante="secundaria" bloco onClick={() => setConfirmando(false)}>
            Cancelar
          </Button>
          <SubmitButton variante="perigo" bloco>
            Excluir
          </SubmitButton>
        </form>
      </Modal>
    </div>
  );
}
