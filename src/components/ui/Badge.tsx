import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type TomBadge = "neutro" | "primaria" | "sucesso" | "alerta" | "perigo" | "info";

const tons: Record<TomBadge, string> = {
  neutro: "bg-superficie-2 text-texto-suave",
  primaria: "bg-primaria-suave text-primaria-hover",
  sucesso: "bg-sucesso-suave text-sucesso",
  alerta: "bg-alerta-suave text-alerta",
  perigo: "bg-perigo-suave text-perigo",
  info: "bg-info-suave text-info",
};

export function Badge({ tom = "neutro", className, ...props }: HTMLAttributes<HTMLSpanElement> & { tom?: TomBadge }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        tons[tom],
        className,
      )}
      {...props}
    />
  );
}
