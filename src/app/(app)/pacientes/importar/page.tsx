import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ImportarPacientes } from "@/components/pacientes/ImportarPacientes";
import { PageHeader } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { hojeSP } from "@/lib/datas";

export const metadata: Metadata = { title: "Importar pacientes" };

export default async function Page() {
  await exigirPapelPagina(["dona", "recepcao"]);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/pacientes" className="mb-2 inline-flex h-11 items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="size-4" aria-hidden /> Pacientes
      </Link>
      <PageHeader titulo="Importar pacientes" descricao="Traga a lista que você já tem em planilha." />
      <ImportarPacientes hoje={hojeSP()} />
    </div>
  );
}
