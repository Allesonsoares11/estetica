"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui";
import type { ResultadoAcao } from "@/lib/acoes";

/** Botão "Desativar"/"Reativar" (nunca exclui). Pede confirmação antes de desativar. */
export function BotaoAtivo({
  ativo,
  acao,
  textoConfirmacao,
}: {
  ativo: boolean;
  acao: (ativo: boolean) => Promise<ResultadoAcao>;
  textoConfirmacao: string;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  return (
    <div className="space-y-1">
      <Button
        variante={ativo ? "fantasma" : "secundaria"}
        tamanho="lg"
        bloco
        carregando={pendente}
        className={ativo ? "text-perigo" : undefined}
        onClick={() => {
          if (ativo && !window.confirm(textoConfirmacao)) return;
          iniciar(async () => {
            setErro(null);
            const r = await acao(!ativo);
            if (!r.ok) setErro(r.erro);
          });
        }}
      >
        {ativo ? "Desativar" : "Reativar"}
      </Button>
      {erro && <p className="text-sm text-perigo">{erro}</p>}
    </div>
  );
}
