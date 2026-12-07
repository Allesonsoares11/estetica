"use client";

import { ShieldX } from "lucide-react";
import { useState, useTransition } from "react";
import { anonimizarPaciente } from "@/app/(app)/pacientes/actions";
import { Button, Input, Modal } from "@/components/ui";

/** "Excluir dados da paciente (LGPD)" — só a dona. Anonimiza o cadastro e mantém os números financeiros. */
export function BotaoAnonimizar({ id, nome }: { id: string; nome: string }) {
  const [aberto, setAberto] = useState(false);
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const pronto = confirmacao.trim().toUpperCase() === "EXCLUIR";

  const confirmar = () =>
    iniciar(async () => {
      setErro(null);
      const r = await anonimizarPaciente(id);
      if (r.ok) setAberto(false);
      else setErro(r.erro);
    });

  return (
    <>
      <Button
        variante="fantasma"
        tamanho="lg"
        bloco
        className="text-perigo"
        onClick={() => {
          setConfirmacao("");
          setErro(null);
          setAberto(true);
        }}
      >
        <ShieldX className="size-5" aria-hidden /> Excluir dados da paciente (LGPD)
      </Button>
      <Modal
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Excluir dados pessoais?"
        rodape={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundaria" tamanho="lg" onClick={() => setAberto(false)}>
              Voltar
            </Button>
            <Button variante="perigo" tamanho="lg" carregando={pendente} disabled={!pronto} onClick={confirmar}>
              Excluir dados
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-sm text-texto">
          <p>
            Use quando <strong>{nome}</strong> pedir a exclusão dos dados. O nome, CPF, telefone, e-mail, nascimento e
            observações são apagados (também do histórico de alterações) e não dá para desfazer.
          </p>
          <p>Os atendimentos e pagamentos continuam contando no financeiro, sem identificar a paciente.</p>
          <Input
            label='Digite "EXCLUIR" para confirmar'
            value={confirmacao}
            onChange={(e) => setConfirmacao(e.target.value)}
            autoComplete="off"
          />
          {erro && <p className="text-perigo">{erro}</p>}
        </div>
      </Modal>
    </>
  );
}
