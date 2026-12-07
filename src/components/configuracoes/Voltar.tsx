import { ChevronLeft } from "lucide-react";
import Link from "next/link";

/** Link "Configurações" para voltar ao índice. */
export function VoltarConfiguracoes() {
  return (
    <Link
      href="/configuracoes"
      className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-campo)] px-2 text-sm text-texto-suave hover:text-texto"
    >
      <ChevronLeft className="size-4" aria-hidden />
      Configurações
    </Link>
  );
}
