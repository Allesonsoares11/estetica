import type { Metadata } from "next";
import { FormProcedimento } from "@/components/procedimentos/FormProcedimento";
import { Card, PageHeader } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { comUsuario } from "@/lib/db";
import { carregarInsumos } from "@/lib/procedimentos/consultas";

export const metadata: Metadata = { title: "Novo procedimento" };

export default async function Page() {
  const ctx = await exigirPapelPagina(["dona"]);
  const insumos = await comUsuario(ctx.usuario.id, (db) => carregarInsumos(db, ctx.clinica.id));
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader titulo="Novo procedimento" descricao="Informe o preço que a sua clínica cobra." />
      <Card>
        <FormProcedimento insumos={insumos} />
      </Card>
    </div>
  );
}
