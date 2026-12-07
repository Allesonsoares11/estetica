"use client";

import { useState, useTransition, type FormEvent } from "react";
import type { ResultadoAcao } from "@/lib/acoes";

/**
 * Envia um <form> para uma server action sem o reset automático do React 19
 * (os campos não se apagam quando a action devolve erro).
 */
export function useAcaoForm(
  acao: (formData: FormData) => Promise<ResultadoAcao>,
  aoSucesso?: (formulario: HTMLFormElement) => void,
) {
  const [estado, setEstado] = useState<ResultadoAcao | null>(null);
  const [pendente, iniciar] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);
    iniciar(async () => {
      try {
        const r = await acao(formData);
        setEstado(r);
        if (r.ok) aoSucesso?.(form);
      } catch {
        setEstado({ ok: false, erro: "Não foi possível salvar. Verifique sua conexão e tente novamente." });
      }
    });
  }

  return { estado, pendente, onSubmit, limpar: () => setEstado(null) };
}

export function erroDoCampo(estado: ResultadoAcao | null, campo: string): string | undefined {
  return estado && !estado.ok ? estado.campos?.[campo] : undefined;
}
