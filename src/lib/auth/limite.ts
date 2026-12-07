import "server-only";

import { sql } from "kysely";
import { headers } from "next/headers";
import { dbSistema } from "@/lib/db";

/**
 * Limite de tentativas de login (tabela tentativas_login, só falhas). Numa janela de 15 min:
 *   - 5 falhas do mesmo e-mail no mesmo IP, ou
 *   - 20 falhas do mesmo e-mail em qualquer IP (força bruta distribuída), ou
 *   - 50 falhas do mesmo IP (vários e-mails)
 * bloqueiam novas tentativas até a janela passar. Login certo apaga as falhas daquele e-mail+IP.
 */
const MAX_EMAIL_IP = 5;
const MAX_EMAIL = 20;
const MAX_IP = 50;
const inicioDaJanela = () => sql<string>`now() - interval '15 minutes'`;

/** IP de quem fez a requisição. Atrás de proxy reverso (nginx/Caddy), vem no X-Forwarded-For. */
export async function ipDaRequisicao(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim();
  return (ip || "desconhecido").slice(0, 64);
}

export async function loginBloqueado(email: string, ip: string): Promise<boolean> {
  const r = await dbSistema
    .selectFrom("tentativas_login")
    .select([
      sql<number>`count(*) filter (where email = ${email} and ip = ${ip})`.as("email_ip"),
      sql<number>`count(*) filter (where email = ${email})`.as("email"),
      sql<number>`count(*) filter (where ip = ${ip})`.as("ip"),
    ])
    .where("criado_em", ">", inicioDaJanela())
    .where((eb) => eb.or([eb("email", "=", email), eb("ip", "=", ip)]))
    .executeTakeFirstOrThrow();
  return r.email_ip >= MAX_EMAIL_IP || r.email >= MAX_EMAIL || r.ip >= MAX_IP;
}

export async function registrarFalhaLogin(email: string, ip: string): Promise<void> {
  await dbSistema.insertInto("tentativas_login").values({ email, ip }).execute();
  // limpeza oportunista do que já saiu da janela há tempo
  await dbSistema
    .deleteFrom("tentativas_login")
    .where("criado_em", "<", sql<string>`now() - interval '1 day'`)
    .execute();
}

export async function limparFalhasLogin(email: string, ip: string): Promise<void> {
  await dbSistema.deleteFrom("tentativas_login").where("email", "=", email).where("ip", "=", ip).execute();
}
