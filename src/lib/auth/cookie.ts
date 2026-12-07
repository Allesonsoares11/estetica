/**
 * Cookie da sessão (sem dependências de servidor: usado também pelo src/proxy.ts).
 * Guarda um token aleatório de 32 bytes; o banco guarda só o SHA-256 dele (tabela sessoes).
 */
export const COOKIE_SESSAO = "sessao";

/** 30 dias, renovados a cada uso (expiração deslizante). */
export const DURACAO_SESSAO_S = 60 * 60 * 24 * 30;

/**
 * `secure` em produção. COOKIE_SECURE=false só se o app for servido sem HTTPS (ex.: teste
 * por IP): o navegador não guarda cookie `secure` em http:// e o login não funcionaria.
 */
export function opcoesCookieSessao() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false",
    sameSite: "lax" as const,
    path: "/",
    maxAge: DURACAO_SESSAO_S,
  };
}

/** Formato do token (base64url de 32 bytes): descarta lixo antes de ir ao banco. */
export function tokenValido(token: string | undefined): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}
