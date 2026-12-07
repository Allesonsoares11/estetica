"use client";

import { useFormStatus } from "react-dom";
import { Button, type ButtonProps } from "./Button";

/** Botão de envio que mostra carregamento enquanto a server action do <form> roda. */
export function SubmitButton({ children, ...props }: Omit<ButtonProps, "type" | "carregando">) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" carregando={pending} {...props}>
      {children}
    </Button>
  );
}
