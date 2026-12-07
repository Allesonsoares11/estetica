import type { ResultadoAcao } from "@/lib/acoes";

/** Mensagem de sucesso/erro de um formulário de configuração. */
export function AvisoResultado({ estado }: { estado: ResultadoAcao | null }) {
  if (!estado) return null;
  if (estado.ok) {
    return estado.mensagem ? (
      <p role="status" className="rounded-[var(--radius-campo)] bg-sucesso-suave p-3 text-sm text-sucesso">
        {estado.mensagem}
      </p>
    ) : null;
  }
  return (
    <p role="alert" className="rounded-[var(--radius-campo)] bg-perigo-suave p-3 text-sm text-perigo">
      {estado.erro}
    </p>
  );
}
