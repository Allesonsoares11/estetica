import Link from "next/link";
import { classesBotao } from "@/components/ui";

export default function NaoEncontrado() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <p className="font-titulo text-5xl text-primaria">404</p>
      <h1 className="mt-3 text-lg font-semibold">Página não encontrada</h1>
      <p className="mt-1 text-sm text-texto-suave">O endereço pode ter mudado ou não existe mais.</p>
      <Link href="/" className={classesBotao({ className: "mt-6" })}>
        Voltar ao início
      </Link>
    </main>
  );
}
