"use client";

import { LogOut, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { sair } from "@/app/(auth)/actions";
import { trocarClinica } from "@/app/(app)/actions";
import { Sheet } from "@/components/ui";
import { cn } from "@/lib/cn";
import { NOMES_PAPEL, type Papel } from "@/lib/permissoes";
import { estaAtivo, itensVisiveis } from "./navegacao";

export type AppShellProps = {
  clinica: { id: string; nome: string };
  nomeUsuario: string;
  papel: Papel;
  clinicas: Array<{ id: string; nome: string }>;
  children: ReactNode;
};

export function AppShell({ clinica, nomeUsuario, papel, clinicas, children }: AppShellProps) {
  const pathname = usePathname();
  const [maisAberto, setMaisAberto] = useState(false);
  const itens = itensVisiveis(papel);
  const principais = itens.filter((i) => i.principal);
  const secundarios = itens.filter((i) => !i.principal);

  return (
    <div className="min-h-dvh bg-fundo">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-borda bg-superficie lg:flex">
        <div className="border-b border-borda px-5 py-5">
          <p className="text-xs font-medium tracking-wide text-texto-suave uppercase">Clínica</p>
          <p className="mt-0.5 truncate font-titulo text-lg font-semibold text-texto">{clinica.nome}</p>
          <SeletorClinica clinicaAtual={clinica.id} clinicas={clinicas} />
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Navegação principal">
          {itens.map((item) => {
            const ativo = estaAtivo(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={ativo ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors",
                  ativo
                    ? "bg-primaria-suave text-primaria-hover"
                    : "text-texto-suave hover:bg-superficie-2 hover:text-texto",
                )}
              >
                <item.icone className="size-5" aria-hidden />
                {item.rotulo}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-borda p-3">
          <div className="px-3 pb-2">
            <p className="truncate text-sm font-medium text-texto">{nomeUsuario}</p>
            <p className="text-xs text-texto-suave">{NOMES_PAPEL[papel]}</p>
          </div>
          <form action={sair}>
            <button
              type="submit"
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium text-texto-suave hover:bg-superficie-2 hover:text-texto"
            >
              <LogOut className="size-5" aria-hidden />
              Sair
            </button>
          </form>
        </div>
      </aside>

      {/* Header (celular) */}
      <header className="sticky top-0 z-20 border-b border-borda bg-superficie/95 backdrop-blur lg:hidden">
        <div className="flex h-14 items-center justify-between px-4 pt-[env(safe-area-inset-top)]">
          <p className="truncate font-titulo text-lg font-semibold text-texto">{clinica.nome}</p>
          <span className="shrink-0 text-xs text-texto-suave">{NOMES_PAPEL[papel]}</span>
        </div>
      </header>

      <div className="lg:pl-64">
        <main className="mx-auto w-full max-w-5xl min-w-0 px-4 pt-5 pb-28 lg:px-8 lg:pt-8 lg:pb-10">{children}</main>
      </div>

      {/* Barra inferior (celular) */}
      <nav
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-borda bg-superficie lg:hidden"
        aria-label="Navegação principal"
      >
        <ul className="flex">
          {principais.map((item) => {
            const ativo = estaAtivo(pathname, item.href);
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={ativo ? "page" : undefined}
                  className={cn(
                    "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium",
                    ativo ? "text-primaria" : "text-texto-suave",
                  )}
                >
                  <item.icone className="size-5" aria-hidden />
                  {item.rotulo}
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => setMaisAberto(true)}
              className={cn(
                "flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium",
                secundarios.some((i) => estaAtivo(pathname, i.href)) ? "text-primaria" : "text-texto-suave",
              )}
            >
              <Menu className="size-5" aria-hidden />
              Mais
            </button>
          </li>
        </ul>
      </nav>

      <Sheet aberto={maisAberto} aoFechar={() => setMaisAberto(false)} titulo="Mais opções" descricao={nomeUsuario}>
        <ul className="space-y-1">
          {secundarios.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={() => setMaisAberto(false)}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-base text-texto hover:bg-superficie-2"
              >
                <item.icone className="size-5 text-texto-suave" aria-hidden />
                {item.rotulo}
              </Link>
            </li>
          ))}
          <li>
            <form action={sair}>
              <button
                type="submit"
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-base text-perigo hover:bg-perigo-suave"
              >
                <LogOut className="size-5" aria-hidden />
                Sair
              </button>
            </form>
          </li>
        </ul>
        {clinicas.length > 1 && (
          <div className="mt-4 border-t border-borda pt-4">
            <SeletorClinica clinicaAtual={clinica.id} clinicas={clinicas} />
          </div>
        )}
      </Sheet>
    </div>
  );
}

function SeletorClinica({
  clinicaAtual,
  clinicas,
}: {
  clinicaAtual: string;
  clinicas: Array<{ id: string; nome: string }>;
}) {
  if (clinicas.length < 2) return null;
  return (
    <form action={trocarClinica} className="mt-2">
      <label className="sr-only" htmlFor="seletor-clinica">
        Trocar de clínica
      </label>
      <select
        id="seletor-clinica"
        name="clinica_id"
        defaultValue={clinicaAtual}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="w-full rounded-lg border border-borda bg-superficie px-2 py-1.5 text-sm"
      >
        {clinicas.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </select>
    </form>
  );
}
