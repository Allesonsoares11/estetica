import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/AuthCard";
import { FormLogin } from "@/components/auth/Formularios";
import { getSessao } from "@/lib/auth/sessao";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ proxima?: string }> }) {
  // Já logada (sessão válida no banco): vai direto para o início. Cookie vencido mostra o formulário.
  if (await getSessao()) redirect("/");
  const { proxima } = await searchParams;
  return (
    <AuthCard titulo="Bem-vinda de volta" subtitulo="Entre para acessar sua clínica">
      <FormLogin proxima={proxima} />
    </AuthCard>
  );
}
