"use server";

import { sql } from "kysely";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ResultadoAcao } from "@/lib/acoes";
import { ipDaRequisicao, limparFalhasLogin, loginBloqueado, registrarFalhaLogin } from "@/lib/auth/limite";
import { HASH_FICTICIO, gerarHashSenha, verificarSenha } from "@/lib/auth/senha";
import { criarSessao, encerrarSessao, getSessao } from "@/lib/auth/sessao";
import { COOKIE_CLINICA_ATUAL } from "@/lib/contexto";
import { comUsuario, dbSistema } from "@/lib/db";

function destinoSeguro(proxima: FormDataEntryValue | null): string {
  const valor = typeof proxima === "string" ? proxima : "";
  // só caminhos internos (evita open redirect; "/\x" vira "//x" no navegador)
  return valor.startsWith("/") && !valor.startsWith("//") && !valor.includes("\\") ? valor : "/";
}

function lerEmail(formData: FormData) {
  return String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
}

export async function entrar(_anterior: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const email = lerEmail(formData);
  const senha = String(formData.get("senha") ?? "");
  if (!email || !senha) return { ok: false, erro: "Informe e-mail e senha." };

  const ip = await ipDaRequisicao();
  if (await loginBloqueado(email, ip)) {
    return { ok: false, erro: "Muitas tentativas sem sucesso. Aguarde 15 minutos e tente de novo." };
  }

  const usuario = await dbSistema
    .selectFrom("usuarios")
    .select(["id", "senha_hash"])
    .where("email", "=", email)
    .executeTakeFirst();
  // Sem conta, confere contra um hash fictício: a resposta leva o mesmo tempo (não revela e-mails).
  const senhaCerta = await verificarSenha(senha, usuario?.senha_hash ?? HASH_FICTICIO);
  if (!usuario || !senhaCerta) {
    await registrarFalhaLogin(email, ip);
    return { ok: false, erro: "E-mail ou senha incorretos." };
  }

  await limparFalhasLogin(email, ip);
  await criarSessao(usuario.id);
  redirect(destinoSeguro(formData.get("proxima")));
}

export async function cadastrar(_anterior: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const nome = String(formData.get("nome") ?? "").trim();
  const email = lerEmail(formData);
  const senha = String(formData.get("senha") ?? "");

  if (!nome || !email || !senha) return { ok: false, erro: "Preencha todos os campos." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { ok: false, erro: "Informe um e-mail válido." };
  }
  if (senha.length < 8) return { ok: false, erro: "A senha deve ter pelo menos 8 caracteres." };
  if (senha.length > 200) return { ok: false, erro: "A senha pode ter no máximo 200 caracteres." };

  const senhaHash = await gerarHashSenha(senha);
  const criado = await dbSistema
    .insertInto("usuarios")
    .values({ email, nome: nome.slice(0, 200), senha_hash: senhaHash })
    .onConflict((oc) => oc.column("email").doNothing())
    .returning("id")
    .executeTakeFirst();
  if (!criado) return { ok: false, erro: "Já existe uma conta com este e-mail." };

  await criarSessao(criado.id);
  redirect("/criar-clinica");
}

export async function criarClinica(_anterior: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const nomeClinica = String(formData.get("nome_clinica") ?? "").trim();
  const nomeDona = String(formData.get("nome_dona") ?? "").trim();
  if (!nomeClinica || !nomeDona) return { ok: false, erro: "Informe o nome da clínica e o seu nome." };

  const usuario = await getSessao();
  if (!usuario) redirect("/login");

  let clinicaId: string;
  try {
    const { rows } = await comUsuario(usuario.id, (db) =>
      sql<{ id: string }>`select public.criar_clinica(${nomeClinica}, ${nomeDona}) as id`.execute(db),
    );
    clinicaId = rows[0].id;
  } catch {
    return { ok: false, erro: "Não foi possível criar a clínica. Tente novamente." };
  }

  (await cookies()).set(COOKIE_CLINICA_ATUAL, clinicaId, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  redirect("/");
}

export async function sair() {
  await encerrarSessao();
  (await cookies()).delete(COOKIE_CLINICA_ATUAL);
  redirect("/login");
}
