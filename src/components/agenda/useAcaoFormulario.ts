"use client";

import { useState, useTransition, type FormEvent } from "react";
import type { ResultadoAcao } from "@/lib/acoes";

/**
 * Envia um formulário para uma server action sem o reset automático do React 19
 * (assim os campos não se apagam quando a action devolve um erro).
 */
export function useAcaoFormulario<T>(
  acao: (prev: ResultadoAcao<T> | null, formData: FormData) => Promise<ResultadoAcao<T>>,
  aoSucesso?: (resultado: Extract<ResultadoAcao<T>, { ok: true }>) => void,
) {
  const [estado, setEstado] = useState<ResultadoAcao<T> | null>(null);
  const [pendente, iniciar] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(e.currentTarget, submitter instanceof HTMLButtonElement ? submitter : null);
    iniciar(async () => {
      try {
        const r = await acao(estado, formData);
        setEstado(r);
        if (r.ok) aoSucesso?.(r);
      } catch {
        setEstado({ ok: false, erro: "Não foi possível salvar. Verifique sua conexão e tente novamente." });
      }
    });
  }

  return { estado, pendente, onSubmit, limpar: () => setEstado(null) };
}

export function erroCampo(estado: ResultadoAcao<unknown> | null, campo: string): string | undefined {
  return estado && !estado.ok ? estado.campos?.[campo] : undefined;
}
