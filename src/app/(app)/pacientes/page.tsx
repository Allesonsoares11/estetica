// MÓDULO: Pacientes — agente Pacientes/Procedimentos
import { FileUp, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ListaPacientes } from "@/components/pacientes/ListaPacientes";
import { classesBotao, PageHeader } from "@/components/ui";
import { exigirContexto, permissoes } from "@/lib/contexto";
import { hojeSP } from "@/lib/datas";
import { comUsuario } from "@/lib/db";
import { listarPacientes } from "@/lib/pacientes/consultas";

export const metadata: Metadata = { title: "Pacientes" };

export default async function Page() {
  const ctx = await exigirContexto();
  const pacientes = await comUsuario(ctx.usuario.id, (db) => listarPacientes(db, ctx.clinica.id));
  const podeEditar = permissoes.editarPacientes(ctx.papel);

  return (
    <>
      <PageHeader
        titulo="Pacientes"
        descricao="Cadastro e histórico das pacientes."
        acoes={
          podeEditar && pacientes.length > 0 ? (
            <Link
              href="/pacientes/importar"
              className={classesBotao({ variante: "secundaria" })}
              aria-label="Importar pacientes de planilha"
            >
              <FileUp className="size-5" aria-hidden />
              <span className="hidden sm:inline">Importar</span>
            </Link>
          ) : undefined
        }
      />

      {podeEditar && pacientes.length > 0 && (
        <Link
          href="/pacientes/nova"
          className={classesBotao({ tamanho: "lg", bloco: true, className: "mb-4 sm:w-auto" })}
        >
          <UserPlus className="size-5" aria-hidden /> Nova paciente
        </Link>
      )}

      <ListaPacientes
        pacientes={pacientes.map((p) => ({
          id: p.id,
          nome: p.nome,
          telefone: p.telefone,
          email: p.email,
          data_nascimento: p.data_nascimento,
          ativo: p.ativo,
          ultima_visita: p.ultima_visita,
          proxima_visita: p.proxima_visita,
        }))}
        hoje={hojeSP()}
        podeEditar={podeEditar}
      />
    </>
  );
}
