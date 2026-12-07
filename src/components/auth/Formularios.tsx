"use client";

import Link from "next/link";
import { useActionState } from "react";
import { cadastrar, criarClinica, entrar } from "@/app/(auth)/actions";
import { Input, SubmitButton } from "@/components/ui";

function Mensagem({ estado }: { estado: { ok: boolean; erro?: string; mensagem?: string } | null }) {
  if (!estado) return null;
  if (!estado.ok)
    return (
      <p role="alert" className="rounded-lg bg-perigo-suave px-3 py-2 text-sm text-perigo">
        {estado.erro}
      </p>
    );
  if (estado.mensagem)
    return <p className="rounded-lg bg-sucesso-suave px-3 py-2 text-sm text-sucesso">{estado.mensagem}</p>;
  return null;
}

export function FormLogin({ proxima }: { proxima?: string }) {
  const [estado, acao] = useActionState(entrar, null);
  return (
    <form action={acao} className="space-y-4">
      <input type="hidden" name="proxima" value={proxima ?? "/"} />
      <Input label="E-mail" name="email" type="email" autoComplete="email" required />
      <Input label="Senha" name="senha" type="password" autoComplete="current-password" required />
      <Mensagem estado={estado} />
      <SubmitButton bloco>Entrar</SubmitButton>
      <p className="text-center text-sm text-texto-suave">
        Ainda não tem conta?{" "}
        <Link
          href="/cadastro"
          className="inline-flex min-h-11 items-center px-1 font-medium text-primaria hover:underline"
        >
          Cadastre-se
        </Link>
      </p>
    </form>
  );
}

export function FormCadastro() {
  const [estado, acao] = useActionState(cadastrar, null);
  return (
    <form action={acao} className="space-y-4">
      <Input label="Seu nome" name="nome" autoComplete="name" required />
      <Input label="E-mail" name="email" type="email" autoComplete="email" required />
      <Input
        label="Senha"
        name="senha"
        type="password"
        autoComplete="new-password"
        minLength={8}
        dica="Mínimo de 8 caracteres."
        required
      />
      <Mensagem estado={estado} />
      <SubmitButton bloco>Criar conta</SubmitButton>
      <p className="text-center text-sm text-texto-suave">
        Já tem conta?{" "}
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center px-1 font-medium text-primaria hover:underline"
        >
          Entrar
        </Link>
      </p>
    </form>
  );
}

export function FormCriarClinica({ nomeSugerido }: { nomeSugerido?: string }) {
  const [estado, acao] = useActionState(criarClinica, null);
  return (
    <form action={acao} className="space-y-4">
      <Input label="Nome da clínica" name="nome_clinica" placeholder="Ex.: Studio Bella Pele" required />
      <Input label="Seu nome" name="nome_dona" defaultValue={nomeSugerido} autoComplete="name" required />
      <Mensagem estado={estado} />
      <SubmitButton bloco>Criar minha clínica</SubmitButton>
    </form>
  );
}
