import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/AuthCard";
import { FormCadastro } from "@/components/auth/Formularios";
import { getSessao } from "@/lib/auth/sessao";

export const metadata: Metadata = { title: "Criar conta" };

export default async function CadastroPage() {
  if (await getSessao()) redirect("/");
  return (
    <AuthCard titulo="Crie sua conta" subtitulo="Comece a organizar sua clínica em poucos minutos">
      <FormCadastro />
    </AuthCard>
  );
}
