"use client";

import { useId } from "react";
import { salvarTaxas } from "@/app/(app)/configuracoes/taxas/actions";
import { CAMPOS_TAXA, nomeCampoTaxa } from "@/app/(app)/configuracoes/taxas/campos";
import { Button, Card, classesCampo } from "@/components/ui";
import { cn } from "@/lib/cn";
import { ROTULO_FORMA_PAGAMENTO } from "@/lib/rotulos";
import { AvisoResultado } from "./Aviso";
import { erroDoCampo, useAcaoForm } from "./useAcao";

function CampoTaxa({ nome, rotulo, valor, erro }: { nome: string; rotulo: string; valor: string; erro?: string }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <label htmlFor={id} className="text-sm text-texto">
        {rotulo}
        {erro && <span className="block text-xs text-perigo">{erro}</span>}
      </label>
      <div className="relative w-32 shrink-0">
        <input
          id={id}
          name={nome}
          inputMode="decimal"
          autoComplete="off"
          defaultValue={valor}
          aria-invalid={erro ? true : undefined}
          className={cn(classesCampo, "pr-8 text-right tabular-nums")}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-texto-suave">%</span>
      </div>
    </div>
  );
}

export function FormTaxas({ valores }: { valores: Record<string, string> }) {
  const { estado, pendente, onSubmit } = useAcaoForm(salvarTaxas);
  const credito = CAMPOS_TAXA.filter((c) => c.forma === "credito");
  const outros = CAMPOS_TAXA.filter((c) => c.forma !== "credito");

  const campo = (forma: (typeof CAMPOS_TAXA)[number]["forma"], parcelas: number, rotulo: string) => {
    const nome = nomeCampoTaxa(forma, parcelas);
    return (
      <CampoTaxa key={nome} nome={nome} rotulo={rotulo} valor={valores[nome] ?? ""} erro={erroDoCampo(estado, nome)} />
    );
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Card
        titulo="Cartão de crédito"
        descricao="Taxa total da venda em cada número de parcelas. Parcela em branco usa a taxa do 1x."
      >
        <div className="divide-y divide-borda">
          {credito.map((c) =>
            campo(c.forma, c.parcelas, c.parcelas === 1 ? "À vista (1x)" : `Parcelado em ${c.parcelas}x`),
          )}
        </div>
      </Card>

      <Card titulo="Outras formas">
        <div className="divide-y divide-borda">
          {outros.map((c) => campo(c.forma, c.parcelas, ROTULO_FORMA_PAGAMENTO[c.forma]))}
        </div>
      </Card>

      <AvisoResultado estado={estado} />
      <Button type="submit" tamanho="lg" bloco carregando={pendente} className="sm:w-auto">
        Salvar taxas
      </Button>
    </form>
  );
}
