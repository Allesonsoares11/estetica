import type { Metadata } from "next";
import { FormTaxas } from "@/components/configuracoes/FormTaxas";
import { VoltarConfiguracoes } from "@/components/configuracoes/Voltar";
import { PageHeader } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { comUsuario } from "@/lib/db";
import { formatPercentual } from "@/lib/money";
import { nomeCampoTaxa } from "./campos";

export const metadata: Metadata = { title: "Taxas da maquininha" };

export default async function Page() {
  const ctx = await exigirPapelPagina(["dona"]);
  const data = await comUsuario(ctx.usuario.id, (db) =>
    db
      .selectFrom("taxas_forma_pagamento")
      .select(["forma", "parcelas", "taxa_bp"])
      .where("clinica_id", "=", ctx.clinica.id)
      .execute(),
  );

  const valores = Object.fromEntries(
    data.map((t) => [nomeCampoTaxa(t.forma, t.parcelas), formatPercentual(t.taxa_bp).replace("%", "")]),
  );

  return (
    <>
      <VoltarConfiguracoes />
      <PageHeader
        titulo="Taxas da maquininha"
        descricao="Digite a taxa que a sua maquininha ou banco cobra em cada forma de pagamento. Confira no app ou no contrato da maquininha. Deixe em branco o que não tem taxa."
      />
      <p className="mb-4 rounded-[var(--radius-campo)] bg-info-suave p-3 text-sm text-info">
        O sistema usa essas taxas para descontar do valor recebido e mostrar o lucro real. Mudanças valem para os
        próximos recebimentos (os já lançados não mudam).
      </p>
      <FormTaxas valores={valores} />
    </>
  );
}
