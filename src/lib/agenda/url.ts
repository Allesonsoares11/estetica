export type VisaoAgenda = "dia" | "semana";

export type FiltroAgenda = { data: string; visao: VisaoAgenda; prof?: string | null };

/** Monta a URL da agenda mantendo os filtros. Omite valores padrão para URLs curtas. */
export function hrefAgenda(f: FiltroAgenda, hoje?: string): string {
  const p = new URLSearchParams();
  if (!hoje || f.data !== hoje) p.set("data", f.data);
  if (f.visao === "semana") p.set("visao", "semana");
  if (f.prof) p.set("prof", f.prof);
  const qs = p.toString();
  return qs ? `/agenda?${qs}` : "/agenda";
}
