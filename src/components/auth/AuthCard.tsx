import type { ReactNode } from "react";

/** Moldura das telas públicas (login, cadastro, criar clínica). */
export function AuthCard({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-fundo px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#c98a93] to-primaria font-titulo text-3xl text-white shadow-sm">
            E
          </div>
          <h1 className="font-titulo text-2xl font-semibold text-texto">{titulo}</h1>
          {subtitulo && <p className="mt-1 text-sm text-texto-suave">{subtitulo}</p>}
        </div>
        <div className="rounded-[var(--radius-cartao)] border border-borda bg-superficie p-5 shadow-sm">{children}</div>
      </div>
    </main>
  );
}
