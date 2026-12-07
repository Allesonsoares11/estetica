"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { centavosParaTexto, parseBRL } from "@/lib/money";
import { Field, classesCampo } from "./Field";

export type MoneyInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "defaultValue" | "onChange" | "type" | "name"
> & {
  /** Nome do campo no FormData: recebe o valor em CENTAVOS (inteiro) ou "" se vazio. */
  name?: string;
  label?: ReactNode;
  dica?: ReactNode;
  erro?: ReactNode;
  /** Valor inicial em centavos. */
  valorInicial?: number | null;
  /** Chamado a cada alteração com centavos (ou null se vazio/inválido). */
  aoMudar?: (centavos: number | null) => void;
  /** Permite valores negativos (padrão: não). */
  permitirNegativo?: boolean;
  wrapperClassName?: string;
};

/**
 * Campo de dinheiro em reais. Aceita "1.234,56", "1234,56", "150" etc.
 * Envia no formulário um <input type="hidden" name={name}> com o valor em CENTAVOS.
 * Na server action: `const centavos = Number(formData.get("valor"))` (valide Number.isSafeInteger).
 */
export function MoneyInput({
  id,
  name,
  label,
  dica,
  erro,
  valorInicial,
  aoMudar,
  permitirNegativo = false,
  required,
  className,
  wrapperClassName,
  onBlur,
  ...props
}: MoneyInputProps) {
  const autoId = useId();
  const campoId = id ?? autoId;
  const [texto, setTexto] = useState(() => centavosParaTexto(valorInicial ?? null));
  const centavos = parseBRL(texto);
  const invalido = texto.trim() !== "" && (centavos === null || (!permitirNegativo && centavos < 0));
  const valorValido = invalido ? null : centavos;

  return (
    <Field
      id={campoId}
      label={label}
      dica={dica}
      erro={erro ?? (invalido ? "Valor inválido. Use o formato 1.234,56" : undefined)}
      obrigatorio={required}
      className={wrapperClassName}
    >
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-texto-suave">R$</span>
        <input
          id={campoId}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          required={required}
          aria-invalid={erro || invalido ? true : undefined}
          className={cn(classesCampo, "pl-10 text-right tabular-nums", className)}
          value={texto}
          onChange={(e) => {
            const novo = e.target.value.replace(/[^\d.,\-\s]/g, "");
            setTexto(novo);
            const c = parseBRL(novo);
            aoMudar?.(c !== null && (permitirNegativo || c >= 0) ? c : null);
          }}
          onBlur={(e) => {
            if (valorValido !== null) setTexto(centavosParaTexto(valorValido));
            onBlur?.(e);
          }}
          {...props}
        />
      </div>
      {name && <input type="hidden" name={name} value={valorValido ?? ""} />}
    </Field>
  );
}
