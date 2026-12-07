"use client";

import { useId, type ReactNode, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { Field, classesCampo } from "./Field";

export type OpcaoSelect = { valor: string; rotulo: string; desabilitada?: boolean };

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: ReactNode;
  dica?: ReactNode;
  erro?: ReactNode;
  /** Opções; alternativamente passe <option> como children. */
  opcoes?: OpcaoSelect[];
  /** Texto da primeira opção vazia (ex.: "Selecione..."). */
  placeholder?: string;
  wrapperClassName?: string;
};

export function Select({
  id,
  label,
  dica,
  erro,
  opcoes,
  placeholder,
  required,
  className,
  wrapperClassName,
  children,
  ...props
}: SelectProps) {
  const autoId = useId();
  const campoId = id ?? autoId;
  return (
    <Field id={campoId} label={label} dica={dica} erro={erro} obrigatorio={required} className={wrapperClassName}>
      <select
        id={campoId}
        required={required}
        aria-invalid={erro ? true : undefined}
        className={cn(
          classesCampo,
          "appearance-none bg-[length:1rem] bg-[right_0.75rem_center] bg-no-repeat pr-9",
          className,
        )}
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236e6a72' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
        }}
        {...props}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {opcoes?.map((o) => (
          <option key={o.valor} value={o.valor} disabled={o.desabilitada}>
            {o.rotulo}
          </option>
        ))}
        {children}
      </select>
    </Field>
  );
}
