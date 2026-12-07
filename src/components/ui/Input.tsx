"use client";

import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { Field, classesCampo } from "./Field";

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: ReactNode;
  dica?: ReactNode;
  erro?: ReactNode;
  /** Classe do wrapper (o className vai no <input>). */
  wrapperClassName?: string;
};

export function Input({ id, label, dica, erro, required, className, wrapperClassName, ...props }: InputProps) {
  const autoId = useId();
  const campoId = id ?? autoId;
  return (
    <Field id={campoId} label={label} dica={dica} erro={erro} obrigatorio={required} className={wrapperClassName}>
      <input
        id={campoId}
        required={required}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${campoId}-erro` : dica ? `${campoId}-dica` : undefined}
        className={cn(classesCampo, className)}
        {...props}
      />
    </Field>
  );
}

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: ReactNode;
  dica?: ReactNode;
  erro?: ReactNode;
  wrapperClassName?: string;
};

export function Textarea({ id, label, dica, erro, required, className, wrapperClassName, ...props }: TextareaProps) {
  const autoId = useId();
  const campoId = id ?? autoId;
  return (
    <Field id={campoId} label={label} dica={dica} erro={erro} obrigatorio={required} className={wrapperClassName}>
      <textarea
        id={campoId}
        required={required}
        rows={3}
        aria-invalid={erro ? true : undefined}
        className={cn(classesCampo, "h-auto py-2.5", className)}
        {...props}
      />
    </Field>
  );
}
