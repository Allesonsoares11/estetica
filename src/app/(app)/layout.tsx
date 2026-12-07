import { AppShell } from "@/components/layout/AppShell";
import { exigirContexto } from "@/lib/contexto";

/** Layout autenticado: exige login e clínica (senão redireciona para /login ou /criar-clinica). */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await exigirContexto();
  return (
    <AppShell
      clinica={{ id: ctx.clinica.id, nome: ctx.clinica.nome }}
      nomeUsuario={ctx.membro.nome}
      papel={ctx.papel}
      clinicas={ctx.clinicas.map((c) => ({ id: c.id, nome: c.nome }))}
    >
      {children}
    </AppShell>
  );
}
