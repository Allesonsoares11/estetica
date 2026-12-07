"use client";

import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { preverTaxa, registrarRecebimento, type PrevisaoTaxa } from "@/app/(app)/agenda/actions";
import { Button, Input, MoneyInput, Select, Sheet, Textarea } from "@/components/ui";
import { formatBRL, formatPercentual } from "@/lib/money";
import {
  ROTULO_FORMA_PAGAMENTO,
  ROTULO_TIPO_RECEBIMENTO,
  opcoesDe,
  type FormaPagamento,
  type TipoRecebimento,
} from "@/lib/rotulos";
import { erroCampo, useAcaoFormulario } from "./useAcaoFormulario";

const TIPOS: TipoRecebimento[] = ["sinal", "parcela", "quitacao"];

/** Botão "Registrar pagamento" + sheet com o formulário (insere em `recebimentos`). */
export function FormRecebimento({
  atendimentoId,
  falta,
  hoje,
  tipoSugerido,
}: {
  atendimentoId: string;
  /** Falta receber (centavos) — pré-preenche o valor. */
  falta: number;
  hoje: string;
  tipoSugerido: TipoRecebimento;
}) {
  const [aberto, setAberto] = useState(false);
  const [versao, setVersao] = useState(0);
  const [forma, setForma] = useState("");
  const [parcelas, setParcelas] = useState("1");
  const [valor, setValor] = useState<number | null>(falta > 0 ? falta : null);
  const [taxa, setTaxa] = useState<PrevisaoTaxa | null>(null);
  const { estado, pendente, onSubmit, limpar } = useAcaoFormulario(registrarRecebimento, () => setAberto(false));

  // Mostra a taxa que será aplicada antes de salvar (calculada pelo banco com a tabela da clínica).
  useEffect(() => {
    if (!aberto || !forma) return;
    let cancelado = false;
    const timer = setTimeout(async () => {
      try {
        const r = await preverTaxa(forma as FormaPagamento, forma === "credito" ? Number(parcelas) : 1, valor ?? 0);
        if (!cancelado) setTaxa(r);
      } catch {
        if (!cancelado) setTaxa(null);
      }
    }, 250);
    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [aberto, forma, parcelas, valor]);

  return (
    <>
      <Button
        tamanho="lg"
        bloco
        onClick={() => {
          setVersao((v) => v + 1);
          setForma("");
          setParcelas("1");
          setValor(falta > 0 ? falta : null);
          setTaxa(null);
          limpar();
          setAberto(true);
        }}
      >
        <Plus className="size-5" aria-hidden /> Registrar pagamento
      </Button>
      <Sheet aberto={aberto} aoFechar={() => setAberto(false)} titulo="Registrar pagamento">
        <form key={versao} onSubmit={onSubmit} className="space-y-4" noValidate>
          <input type="hidden" name="atendimento_id" value={atendimentoId} />
          <Select
            label="Tipo"
            name="tipo"
            required
            defaultValue={tipoSugerido}
            opcoes={TIPOS.map((t) => ({ valor: t, rotulo: ROTULO_TIPO_RECEBIMENTO[t] }))}
            erro={erroCampo(estado, "tipo")}
            dica="Sinal: entrada antes do atendimento. Quitação: pagamento do restante."
          />
          <MoneyInput
            label="Valor recebido"
            name="valor"
            required
            valorInicial={falta > 0 ? falta : null}
            aoMudar={setValor}
            erro={erroCampo(estado, "valor")}
            dica={falta > 0 ? `Falta receber ${formatBRL(falta)}.` : undefined}
          />
          <Select
            label="Forma de pagamento"
            name="forma"
            required
            placeholder="Escolha"
            value={forma}
            onChange={(e) => setForma(e.target.value)}
            opcoes={opcoesDe(ROTULO_FORMA_PAGAMENTO)}
            erro={erroCampo(estado, "forma")}
          />
          {forma === "credito" && (
            <Select
              label="Parcelas"
              name="parcelas"
              value={parcelas}
              onChange={(e) => setParcelas(e.target.value)}
              opcoes={Array.from({ length: 12 }, (_, i) => ({
                valor: String(i + 1),
                rotulo: i === 0 ? "À vista (1x)" : `${i + 1}x`,
              }))}
              erro={erroCampo(estado, "parcelas")}
            />
          )}
          <Input
            label="Data do pagamento"
            name="recebido_em"
            type="date"
            required
            max={hoje}
            defaultValue={hoje}
            erro={erroCampo(estado, "recebido_em")}
          />
          <Textarea label="Observações" name="observacoes" rows={2} />
          <TextoTaxa forma={forma} parcelas={Number(parcelas)} taxa={taxa} />
          {estado && !estado.ok && (
            <p role="alert" className="rounded-[var(--radius-campo)] bg-perigo-suave p-3 text-sm text-perigo">
              {estado.erro}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundaria" tamanho="lg" bloco className="sm:w-auto" onClick={() => setAberto(false)}>
              Voltar
            </Button>
            <Button type="submit" tamanho="lg" bloco className="sm:w-auto" carregando={pendente}>
              Salvar pagamento
            </Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}

function TextoTaxa({ forma, parcelas, taxa }: { forma: string; parcelas: number; taxa: PrevisaoTaxa | null }) {
  if (!forma) {
    return (
      <p className="text-sm text-texto-suave">
        A taxa da maquininha é calculada automaticamente pela tabela de taxas da clínica.
      </p>
    );
  }
  if (!taxa) return <p className="text-sm text-texto-suave">Calculando a taxa...</p>;
  if (!taxa.ok) {
    return (
      <p role="alert" className="rounded-[var(--radius-campo)] bg-alerta-suave p-3 text-sm text-texto">
        {taxa.erro}
      </p>
    );
  }
  if (taxa.taxaBp === 0) {
    return <p className="text-sm text-texto-suave">Sem taxa para esta forma de pagamento.</p>;
  }
  const faixa =
    forma === "credito" && taxa.parcelasFaixa !== parcelas
      ? ` (usando a taxa de ${taxa.parcelasFaixa}x, a faixa cadastrada mais próxima)`
      : "";
  return (
    <p className="rounded-[var(--radius-campo)] bg-info-suave p-3 text-sm text-texto">
      Taxa que será descontada: <strong>{formatBRL(taxa.taxaCentavos)}</strong> ({formatPercentual(taxa.taxaBp)}
      {faixa}).
    </p>
  );
}
