// MÓDULO: Configurações — página índice
import { ChevronRight, CreditCard, Download, Lock, MessageCircle, Percent, Store, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { exigirContexto } from "@/lib/contexto";
import { NOMES_PAPEL } from "@/lib/permissoes";

export const metadata: Metadata = { title: "Configurações" };

const SECOES = [
  {
    href: "/configuracoes/clinica",
    titulo: "Dados da clínica",
    descricao: "Nome, telefone, cor e imposto",
    icone: Store,
  },
  {
    href: "/configuracoes/taxas",
    titulo: "Taxas da maquininha",
    descricao: "Quanto cada forma de pagamento desconta",
    icone: CreditCard,
  },
  { href: "/configuracoes/equipe", titulo: "Equipe", descricao: "Quem trabalha com você", icone: Users },
  {
    href: "/configuracoes/comissoes",
    titulo: "Comissões",
    descricao: "Quanto cada profissional recebe",
    icone: Percent,
  },
  {
    href: "/configuracoes/mensagens",
    titulo: "Mensagens do WhatsApp",
    descricao: "Textos dos lembretes para as pacientes",
    icone: MessageCircle,
  },
  { href: "/configuracoes/dados", titulo: "Exportar meus dados", descricao: "Baixe tudo em planilha", icone: Download },
];

export default async function Page() {
  const ctx = await exigirContexto();

  if (ctx.papel !== "dona") {
    return (
      <>
        <PageHeader titulo="Configurações" />
        <div className="flex items-start gap-3 rounded-[var(--radius-cartao)] border border-borda bg-superficie p-4">
          <Lock className="mt-0.5 size-5 shrink-0 text-texto-suave" aria-hidden />
          <div>
            <p className="font-medium text-texto">Somente a dona da clínica altera as configurações.</p>
            <p className="mt-1 text-sm text-texto-suave">
              Você está como {NOMES_PAPEL[ctx.papel]} na {ctx.clinica.nome}. Se precisar mudar algo, fale com a dona.
            </p>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader titulo="Configurações" descricao={ctx.clinica.nome} />
      <ul className="grid gap-3 sm:grid-cols-2">
        {SECOES.map(({ href, titulo, descricao, icone: Icone }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex min-h-16 items-center gap-3 rounded-[var(--radius-cartao)] border border-borda bg-superficie p-4 shadow-sm transition-colors hover:bg-superficie-2"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primaria-suave text-primaria">
                <Icone className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-texto">{titulo}</span>
                <span className="block text-sm text-texto-suave">{descricao}</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-texto-suave" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
