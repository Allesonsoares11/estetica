"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Sheet } from "@/components/ui";
import { hrefAgenda } from "@/lib/agenda/url";
import { FormAgendamento, type ValoresAgendamento } from "./FormAgendamento";
import type { HorarioFuncionamento } from "@/lib/financeiro/capacidade";
import type { OpcaoProcedimento, OpcaoProfissional } from "./tipos";

/** Botão "Agendar" + sheet com o formulário de novo agendamento. */
export function BotaoAgendar({
  data,
  profissionalPadrao,
  procedimentos,
  profissionais,
  podeForcar,
  horario,
  rotulo = "Agendar",
  variante = "primaria",
}: {
  data: string;
  profissionalPadrao?: string | null;
  procedimentos: OpcaoProcedimento[];
  profissionais: OpcaoProfissional[];
  podeForcar: boolean;
  horario: HorarioFuncionamento | null;
  rotulo?: string;
  variante?: "primaria" | "secundaria";
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [versao, setVersao] = useState(0);

  const inicial: ValoresAgendamento = {
    paciente: null,
    procedimentoId: "",
    profissionalId: profissionalPadrao ?? (profissionais.length === 1 ? profissionais[0].id : ""),
    data,
    hora: "",
    duracao: null,
    valor: null,
    observacoes: "",
  };

  return (
    <>
      <Button
        variante={variante}
        tamanho="lg"
        onClick={() => {
          setVersao((v) => v + 1);
          setAberto(true);
        }}
      >
        <Plus className="size-5" aria-hidden /> {rotulo}
      </Button>
      <Sheet aberto={aberto} aoFechar={() => setAberto(false)} titulo="Novo agendamento">
        {procedimentos.length === 0 ? (
          <p className="text-texto-suave">
            Cadastre pelo menos um procedimento (com o preço da sua clínica) antes de agendar. Vá em{" "}
            <Link href="/procedimentos" className="font-medium text-primaria underline">
              Procedimentos
            </Link>
            .
          </p>
        ) : (
          <FormAgendamento
            key={versao}
            inicial={inicial}
            procedimentos={procedimentos}
            profissionais={profissionais}
            podeForcar={podeForcar}
            horario={horario}
            aoCancelar={() => setAberto(false)}
            aoConcluir={(d) => {
              setAberto(false);
              router.push(hrefAgenda({ data: d.data, visao: "dia", prof: profissionalPadrao }));
            }}
          />
        )}
      </Sheet>
    </>
  );
}
