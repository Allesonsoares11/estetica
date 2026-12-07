import type { Metadata } from "next";
import { FormClinica } from "@/components/configuracoes/FormClinica";
import { VoltarConfiguracoes } from "@/components/configuracoes/Voltar";
import { PageHeader } from "@/components/ui";
import { exigirPapelPagina } from "@/lib/contexto";
import { comUsuario } from "@/lib/db";
import { lerHorario } from "@/lib/financeiro/capacidade";
import { formatPercentual } from "@/lib/money";
import { formatarTelefone } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Dados da clínica" };

export default async function Page() {
  const ctx = await exigirPapelPagina(["dona"]);
  const data = await comUsuario(ctx.usuario.id, (db) =>
    db
      .selectFrom("clinicas")
      .select(["nome", "telefone", "cor_primaria", "aliquota_imposto_bp", "horario_funcionamento"])
      .where("id", "=", ctx.clinica.id)
      .executeTakeFirstOrThrow(),
  );

  return (
    <>
      <VoltarConfiguracoes />
      <PageHeader titulo="Dados da clínica" />
      <FormClinica
        inicial={{
          nome: data.nome,
          telefone: data.telefone ? formatarTelefone(data.telefone) : "",
          corPrimaria: data.cor_primaria,
          aliquota: formatPercentual(data.aliquota_imposto_bp).replace("%", ""),
          horario: lerHorario(data.horario_funcionamento),
        }}
      />
    </>
  );
}
