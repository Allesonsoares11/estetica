"use client";

import { useState, type FormEvent } from "react";
import type { ResultadoAcao } from "@/lib/acoes";

/**
 * Erros por campo de um formulário que SOMEM quando a usuária edita o campo
 * (antes ficavam na tela mesmo depois de corrigido). Use: <form onChange={onChange}>.
 * Campos de dinheiro (MoneyInput) são reconhecidos pelo input escondido com o `name`.
 */
export function useErrosDeCampo<T>(estado: ResultadoAcao<T> | null) {
  const [limpos, setLimpos] = useState<{ estado: unknown; nomes: Set<string> }>({ estado, nomes: new Set() });
  const nomes = limpos.estado === estado ? limpos.nomes : new Set<string>();
  const brutos: Record<string, string> = estado && !estado.ok ? (estado.campos ?? {}) : {};
  const campos = Object.fromEntries(Object.entries(brutos).filter(([k]) => !nomes.has(k)));

  function onChange(e: FormEvent<HTMLFormElement>) {
    const alvo = e.target as HTMLInputElement;
    const nome =
      alvo.name ||
      alvo.closest("div")?.parentElement?.querySelector<HTMLInputElement>('input[type="hidden"][name]')?.name;
    if (!nome || !(nome in brutos) || nomes.has(nome)) return;
    setLimpos({ estado, nomes: new Set([...nomes, nome]) });
  }

  return { campos, onChange };
}
