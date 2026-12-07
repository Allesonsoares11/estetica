import type { Metadata } from "next";
import { FormPaciente } from "@/components/pacientes/FormPaciente";
import { Card, PageHeader } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { hojeSP } from "@/lib/datas";

export const metadata: Metadata = { title: "Nova paciente" };

export default async function Page() {
  await exigirPapelPagina(["dona", "recepcao"]);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader titulo="Nova paciente" descricao="Só o nome é obrigatório. O resto pode ser completado depois." />
      <Card>
        <FormPaciente hoje={hojeSP()} />
      </Card>
    </div>
  );
}
