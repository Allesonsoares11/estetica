import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { sair } from "@/app/(auth)/actions";
import { AuthCard } from "@/components/auth/AuthCard";
import { FormCriarClinica } from "@/components/auth/Formularios";
import { getSessao } from "@/lib/auth/sessao";
import { getContexto } from "@/lib/contexto";

export const metadata: Metadata = { title: "Criar clínica" };

export default async function CriarClinicaPage() {
  const ctx = await getContexto();
  if (!ctx) redirect("/login");

  const usuario = await getSessao();
  const nomeSugerido = usuario?.nome ?? undefined;

  return (
    <AuthCard titulo="Vamos criar sua clínica" subtitulo="Você será a dona e poderá convidar sua equipe depois">
      <FormCriarClinica nomeSugerido={nomeSugerido} />
      <div className="mt-4 flex justify-between text-sm">
        {ctx.clinicas.length > 0 ? (
          <Link href="/" className="text-primaria hover:underline">
            Voltar para minha clínica
          </Link>
        ) : (
          <span />
        )}
        <form action={sair}>
          <button type="submit" className="text-texto-suave hover:underline">
            Sair
          </button>
        </form>
      </div>
    </AuthCard>
  );
}
