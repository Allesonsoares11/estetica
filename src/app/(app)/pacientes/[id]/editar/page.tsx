import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FormPaciente } from "@/components/pacientes/FormPaciente";
import { Card, PageHeader } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { hojeSP } from "@/lib/datas";
import { comUsuario } from "@/lib/db";

export const metadata: Metadata = { title: "Editar paciente" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await exigirPapelPagina(["dona", "recepcao"]);
  if (!UUID.test(id)) notFound();

  const paciente = await comUsuario(ctx.usuario.id, (db) =>
    db
      .selectFrom("pacientes")
      .select(["id", "nome", "telefone", "email", "data_nascimento", "cpf", "observacoes", "consentimento_lgpd_em"])
      .where("id", "=", id)
      .where("clinica_id", "=", ctx.clinica.id)
      .executeTakeFirst(),
  );
  if (!paciente) notFound();

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader titulo="Editar paciente" descricao={paciente.nome} />
      <Card>
        <FormPaciente paciente={paciente} hoje={hojeSP()} />
      </Card>
    </div>
  );
}
