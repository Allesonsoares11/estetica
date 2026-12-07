"use client";

import { UserCheck, UserX } from "lucide-react";
import { useState, useTransition } from "react";
import { alterarAtivoPaciente } from "@/app/(app)/pacientes/actions";
import { Button, Modal } from "@/components/ui";

export function BotaoAtivoPaciente({ id, nome, ativo }: { id: string; nome: string; ativo: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const confirmar = () =>
    iniciar(async () => {
      setErro(null);
      const r = await alterarAtivoPaciente(id, !ativo);
      if (r.ok) setAberto(false);
      else setErro(r.erro);
    });

  if (!ativo) {
    return (
      <div className="space-y-1">
        <Button variante="secundaria" tamanho="lg" bloco carregando={pendente} onClick={confirmar}>
          <UserCheck className="size-5" aria-hidden /> Reativar paciente
        </Button>
        {erro && <p className="text-sm text-perigo">{erro}</p>}
      </div>
    );
  }

  return (
    <>
      <Button variante="fantasma" tamanho="lg" bloco onClick={() => setAberto(true)} className="text-perigo">
        <UserX className="size-5" aria-hidden /> Desativar paciente
      </Button>
      <Modal
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Desativar paciente?"
        rodape={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundaria" tamanho="lg" onClick={() => setAberto(false)}>
              Voltar
            </Button>
            <Button variante="perigo" tamanho="lg" carregando={pendente} onClick={confirmar}>
              Desativar
            </Button>
          </div>
        }
      >
        <p className="text-sm text-texto">
          <strong>{nome}</strong> sai da lista de ativas, mas o cadastro e todo o histórico continuam guardados. Você pode
          reativar quando quiser.
        </p>
        {erro && <p className="mt-3 text-sm text-perigo">{erro}</p>}
      </Modal>
    </>
  );
}
