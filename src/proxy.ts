import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO, opcoesCookieSessao, tokenValido } from "@/lib/auth/cookie";

/** Rotas acessíveis sem login. */
const ROTAS_PUBLICAS = ["/login", "/cadastro", "/api/health"];

function ehRotaPublica(pathname: string) {
  return ROTAS_PUBLICAS.some((rota) => pathname === rota || pathname.startsWith(`${rota}/`));
}

/**
 * Checagem OTIMISTA (só a presença do cookie, sem banco): sem cookie, manda para /login.
 * A validação de verdade (token no banco, não vencido) é feita no servidor por getSessao()
 * / exigirContexto(). Quem já tem sessão válida e abre /login é levada ao início pela
 * própria página (aqui não dá para saber se o cookie ainda vale).
 * Também renova o prazo do cookie a cada navegação (sessão deslizante de 30 dias).
 */
export function proxy(request: NextRequest) {
  const token = request.cookies.get(COOKIE_SESSAO)?.value;
  const { pathname } = request.nextUrl;

  if (!tokenValido(token)) {
    if (ehRotaPublica(pathname)) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname !== "/" ? `?proxima=${encodeURIComponent(pathname)}` : "";
    return NextResponse.redirect(url);
  }

  const resposta = NextResponse.next();
  resposta.cookies.set(COOKIE_SESSAO, token, opcoesCookieSessao());
  return resposta;
}

export const config = {
  matcher: [
    // Tudo, exceto estáticos, imagens, ícones e manifest do PWA.
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icon|apple-icon|pwa-icon|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
