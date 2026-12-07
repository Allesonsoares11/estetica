import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type VarianteBotao = "primaria" | "secundaria" | "fantasma" | "perigo";
export type TamanhoBotao = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-[var(--radius-campo)] font-medium transition-colors " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria " +
  "disabled:cursor-not-allowed disabled:opacity-50 select-none";

const variantes: Record<VarianteBotao, string> = {
  primaria: "bg-primaria text-primaria-texto hover:bg-primaria-hover",
  secundaria: "border border-borda bg-superficie text-texto hover:bg-superficie-2",
  fantasma: "text-texto hover:bg-superficie-2",
  perigo: "bg-perigo text-white hover:opacity-90",
};

const tamanhos: Record<TamanhoBotao, string> = {
  sm: "min-h-11 px-3 text-sm",
  md: "h-11 px-4 text-[15px]",
  lg: "h-12 px-5 text-base",
};

/** Classes do botão — use em <Link className={classesBotao(...)}> para links com cara de botão. */
export function classesBotao(
  opcoes: { variante?: VarianteBotao; tamanho?: TamanhoBotao; bloco?: boolean; className?: string } = {},
) {
  const { variante = "primaria", tamanho = "md", bloco, className } = opcoes;
  return cn(base, variantes[variante], tamanhos[tamanho], bloco && "w-full", className);
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: VarianteBotao;
  tamanho?: TamanhoBotao;
  /** Ocupa toda a largura. */
  bloco?: boolean;
  /** Mostra indicador de carregamento e desabilita. */
  carregando?: boolean;
};

export function Button({
  variante,
  tamanho,
  bloco,
  carregando,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      className={classesBotao({ variante, tamanho, bloco, className })}
      {...props}
    >
      {carregando && (
        <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}
