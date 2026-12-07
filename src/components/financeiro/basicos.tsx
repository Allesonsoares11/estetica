import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { CampoMes } from "./CampoMes";
import { cn } from "@/lib/cn";
import { nomeDoMes } from "@/lib/datas";
import { somarMeses, type Mes } from "@/lib/financeiro/meses";
import { formatBRL, formatPercentual } from "@/lib/money";

/** Valor em reais alinhado, com sinal de negativo destacado. */
export function Valor({
  centavos,
  className,
  destacarNegativo = true,
  sinal = false,
}: {
  centavos: number;
  className?: string;
  destacarNegativo?: boolean;
  /** Mostra "−" na frente (para custos). */
  sinal?: boolean;
}) {
  return (
    <span
      className={cn("tabular-nums whitespace-nowrap", destacarNegativo && centavos < 0 && "text-perigo", className)}
    >
      {sinal && centavos !== 0 ? `− ${formatBRL(centavos)}` : formatBRL(centavos)}
    </span>
  );
}

export function Margem({ bp }: { bp: number | null }) {
  if (bp === null) return <span className="text-texto-suave">—</span>;
  return <span className={cn("tabular-nums", bp < 0 && "text-perigo")}>{formatPercentual(bp)}</span>;
}

/** Navegação entre meses (links GET ?mes=AAAA-MM), preservando outros parâmetros. */
export function SeletorMes({
  mes,
  caminho,
  extras = {},
}: {
  mes: Mes;
  caminho: string;
  extras?: Record<string, string | undefined>;
}) {
  const link = (m: Mes) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(extras)) if (v) p.set(k, v);
    p.set("mes", m);
    return `${caminho}?${p.toString()}`;
  };
  const botao =
    "flex size-11 items-center justify-center rounded-full border border-borda bg-superficie text-texto hover:bg-superficie-2";
  return (
    <div className="flex items-center gap-2">
      <Link href={link(somarMeses(mes, -1))} className={botao} aria-label="Mês anterior">
        <ChevronLeft className="size-5" />
      </Link>
      <Suspense fallback={<span className="h-11 w-40" />}>
        <CampoMes mes={mes} />
      </Suspense>
      <span className="sr-only">{nomeDoMes(mes)}</span>
      <Link href={link(somarMeses(mes, 1))} className={botao} aria-label="Próximo mês">
        <ChevronRight className="size-5" />
      </Link>
    </div>
  );
}

const ABAS = [
  { href: "/financeiro", rotulo: "Resumo" },
  { href: "/financeiro/despesas", rotulo: "Despesas" },
  { href: "/financeiro/recebimentos", rotulo: "Recebimentos" },
  { href: "/financeiro/compras-e-comissoes", rotulo: "Compras e comissões" },
] as const;

export function AbasFinanceiro({ ativa, mes }: { ativa: (typeof ABAS)[number]["href"]; mes?: Mes }) {
  return (
    <nav aria-label="Seções do financeiro" className="-mx-4 mb-5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-1 rounded-full border border-borda bg-superficie p-1">
        {ABAS.map((a) => (
          <li key={a.href}>
            <Link
              href={mes ? `${a.href}?mes=${mes}` : a.href}
              aria-current={a.href === ativa ? "page" : undefined}
              className={cn(
                "flex h-10 items-center rounded-full px-4 text-sm font-medium",
                a.href === ativa ? "bg-primaria text-primaria-texto" : "text-texto-suave hover:bg-superficie-2",
              )}
            >
              {a.rotulo}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Cartão de número grande. */
export function Numero({
  titulo,
  valor,
  explicacao,
  icone,
  tom = "neutro",
  children,
}: {
  titulo: ReactNode;
  valor: number;
  explicacao?: ReactNode;
  icone?: ReactNode;
  tom?: "neutro" | "sucesso" | "alerta" | "info" | "primaria";
  children?: ReactNode;
}) {
  const borda = {
    neutro: "border-borda",
    sucesso: "border-sucesso/40",
    alerta: "border-alerta/40",
    info: "border-info/40",
    primaria: "border-primaria/40",
  }[tom];
  return (
    <div className={cn("rounded-[var(--radius-cartao)] border bg-superficie p-4 shadow-sm", borda)}>
      <div className="flex items-center gap-2 text-sm font-medium text-texto-suave">
        {icone}
        {titulo}
      </div>
      <p className="mt-1 text-2xl font-semibold tracking-tight">
        <Valor centavos={valor} />
      </p>
      {explicacao && <p className="mt-1 text-xs text-texto-suave">{explicacao}</p>}
      {children}
    </div>
  );
}
