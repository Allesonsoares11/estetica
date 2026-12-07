"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Campo de mês que navega ao escolher (mantém os outros filtros da URL). */
export function CampoMes({ mes }: { mes: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <input
      type="month"
      aria-label="Escolher mês"
      value={mes}
      onChange={(e) => {
        const v = e.target.value;
        if (!/^\d{4}-\d{2}$/.test(v)) return;
        const p = new URLSearchParams(params.toString());
        p.set("mes", v);
        router.push(`${pathname}?${p.toString()}`);
      }}
      className="h-11 rounded-full border border-borda bg-superficie px-4 text-center tabular-nums text-texto focus:border-primaria focus:outline-none focus:ring-2 focus:ring-primaria/25"
    />
  );
}
