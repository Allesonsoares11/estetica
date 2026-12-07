import { Bell, CalendarDays, House, type LucideIcon, Settings, Sparkles, Users, Wallet } from "lucide-react";
import { permissoes, type Papel } from "@/lib/permissoes";

export type ItemNav = {
  href: string;
  rotulo: string;
  icone: LucideIcon;
  /** Aparece na barra inferior do celular (os demais ficam em "Mais"). */
  principal: boolean;
  /** Se definido, só aparece para quem passa no teste. */
  visivel?: (papel: Papel | null) => boolean;
};

/** Fonte única da navegação do app (sidebar no desktop, barra inferior + "Mais" no celular). */
export const ITENS_NAV: ItemNav[] = [
  { href: "/", rotulo: "Início", icone: House, principal: true },
  { href: "/agenda", rotulo: "Agenda", icone: CalendarDays, principal: true },
  { href: "/pacientes", rotulo: "Pacientes", icone: Users, principal: true },
  { href: "/financeiro", rotulo: "Financeiro", icone: Wallet, principal: true, visivel: permissoes.verFinanceiro },
  {
    href: "/lembretes",
    rotulo: "Lembretes",
    icone: Bell,
    principal: true,
    visivel: permissoes.registrarRecebimento, // dona e recepção (usa o telefone das pacientes)
  },
  { href: "/procedimentos", rotulo: "Procedimentos", icone: Sparkles, principal: false },
  { href: "/configuracoes", rotulo: "Configurações", icone: Settings, principal: false },
];

export function itensVisiveis(papel: Papel | null) {
  return ITENS_NAV.filter((i) => !i.visivel || i.visivel(papel));
}

export function estaAtivo(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
