"use client";

import { CheckCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { preverTaxa, receberEConcluir, type PrevisaoTaxa } from "@/app/(app)/agenda/actions";
import { Button, Select, Sheet } from "@/components/ui";
import { formatBRL, formatPercentual } from "@/lib/money";
import { ROTULO_FORMA_PAGAMENTO, opcoesDe, type FormaPagamento } from "@/lib/rotulos";
import { erroCampo, useAcaoFormulario } from "./useAcaoFormulario";

/** Um toque: registra a quitação do que falta e marca o atendimento como realizado. */
export function ReceberEConcluir({ atendimentoId, falta }: { atendimentoId: string; falta: number }) {
  const [aberto, setAberto] = useState(false);
  const [forma, setForma] = useState("");
  const [parcelas, setParcelas] = useState("1");
  const [taxa, setTaxa] = useState<PrevisaoTaxa | null>(null);
  const { estado, pendente, onSubmit, limpar } = useAcaoFormulario(receberEConcluir, () => setAberto(false));

  useEffect(() => {
    if (!aberto || !forma) return;
    let cancelado = false;
    preverTaxa(forma as FormaPagamento, forma === "credito" ? Number(parcelas) : 1, falta)
      .then((r) => !cancelado && setTaxa(r))
      .catch(() => !cancelado && setTaxa(null));
    return () => {
      cancelado = true;
    };
  }, [aberto, forma, parcelas, falta]);

  return (
    <>
      <Button
        tamanho="lg"
        bloco
        onClick={() => {
          limpar();
          setForma("");
          setParcelas("1");
          setTaxa(null);
          setAberto(true);
        }}
      >
        <CheckCheck className="size-5" aria-hidden /> Receber {formatBRL(falta)} e concluir
      </Button>
      <Sheet
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Receber e concluir"
        descricao={`Registra o pagamento de ${formatBRL(falta)} (o que falta) e marca o atendimento como realizado.`}
      >
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <input type="hidden" name="id" value={atendimentoId} />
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
            />
          )}
          {forma && taxa && (
            <p
              className={
                taxa.ok
                  ? "rounded-[var(--radius-campo)] bg-info-suave p-3 text-sm text-texto"
                  : "rounded-[var(--radius-campo)] bg-alerta-suave p-3 text-sm text-texto"
              }
            >
              {taxa.ok
                ? taxa.taxaBp > 0
                  ? `Taxa que será descontada: ${formatBRL(taxa.taxaCentavos)} (${formatPercentual(taxa.taxaBp)}).`
                  : "Sem taxa para esta forma de pagamento."
                : taxa.erro}
            </p>
          )}
          {estado && !estado.ok && !erroCampo(estado, "forma") && (
            <p role="alert" className="rounded-[var(--radius-campo)] bg-perigo-suave p-3 text-sm text-perigo">
              {estado.erro}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundaria" tamanho="lg" bloco className="sm:w-auto" onClick={() => setAberto(false)}>
              Voltar
            </Button>
            <Button type="submit" tamanho="lg" bloco className="sm:w-auto" carregando={pendente}>
              Receber e concluir
            </Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
