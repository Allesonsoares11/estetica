import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ListaInsumos } from "@/components/procedimentos/ListaInsumos";
import { PageHeader } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { comUsuario } from "@/lib/db";
import { carregarInsumos } from "@/lib/procedimentos/consultas";

export const metadata: Metadata = { title: "Insumos" };

export default async function Page() {
  // Custos de insumos são informação financeira: só a dona.
  const ctx = await exigirPapelPagina(["dona"]);
  const insumos = await comUsuario(ctx.usuario.id, (db) => carregarInsumos(db, ctx.clinica.id));
  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href="/procedimentos"
        className="mb-2 inline-flex h-11 items-center gap-1 text-sm text-texto-suave hover:text-texto"
      >
        <ArrowLeft className="size-4" aria-hidden /> Procedimentos
      </Link>
      <PageHeader titulo="Insumos" descricao="Materiais usados nos procedimentos e quanto você paga por cada um." />
      <ListaInsumos insumos={insumos} />
    </div>
  );
}
