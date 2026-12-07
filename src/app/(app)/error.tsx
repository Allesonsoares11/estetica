"use client";

import { AlertTriangle } from "lucide-react";
import { Button, EmptyState } from "@/components/ui";

export default function ErroApp({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const semPermissao = error.name === "SemPermissaoError" || error.message.includes("permissão");
  return (
    <EmptyState
      icone={AlertTriangle}
      titulo={semPermissao ? "Acesso não permitido" : "Algo deu errado"}
      descricao={
        semPermissao
          ? "Você não tem permissão para ver ou fazer isso."
          : "Não foi possível carregar esta página. Tente novamente."
      }
      acao={
        <Button variante="secundaria" onClick={() => retry()}>
          Tentar novamente
        </Button>
      }
    />
  );
}
