"use client";

import { CalendarClock } from "lucide-react";
import { useState } from "react";
import { Button, Sheet } from "@/components/ui";
import { FormAgendamento, type ValoresAgendamento } from "./FormAgendamento";
import type { HorarioFuncionamento } from "@/lib/financeiro/capacidade";
import type { OpcaoProcedimento, OpcaoProfissional } from "./tipos";

/** Reagendar/editar: horário, profissional, procedimento, valor fechado e observações. */
export function BotaoReagendar({
  inicial,
  procedimentos,
  profissionais,
  podeForcar,
  horario,
}: {
  inicial: ValoresAgendamento;
  procedimentos: OpcaoProcedimento[];
  profissionais: OpcaoProfissional[];
  podeForcar: boolean;
  horario: HorarioFuncionamento | null;
}) {
  const [aberto, setAberto] = useState(false);
  const [versao, setVersao] = useState(0);
  return (
    <>
      <Button
        variante="secundaria"
        tamanho="lg"
        bloco
        onClick={() => {
          setVersao((v) => v + 1);
          setAberto(true);
        }}
      >
        <CalendarClock className="size-5" aria-hidden /> Reagendar ou editar
      </Button>
      <Sheet aberto={aberto} aoFechar={() => setAberto(false)} titulo="Reagendar ou editar">
        <FormAgendamento
          key={versao}
          inicial={inicial}
          procedimentos={procedimentos}
          profissionais={profissionais}
          podeForcar={podeForcar}
          horario={horario}
          aoCancelar={() => setAberto(false)}
          aoConcluir={() => setAberto(false)}
        />
      </Sheet>
    </>
  );
}
