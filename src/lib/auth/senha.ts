import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

/**
 * Hash de senha com scrypt (módulo `node:crypto`, sem dependência nativa).
 * Formato gravado em `usuarios.senha_hash`: "scrypt$N$r$p$<sal base64>$<hash base64>".
 * Os parâmetros ficam no próprio hash: dá para endurecer depois sem invalidar senhas antigas.
 * N=2^15, r=8, p=3 (recomendação OWASP; ~32 MB de memória por cálculo).
 */
const N = 2 ** 15;
const R = 8;
const P = 3;
const TAMANHO_HASH = 64;
const TAMANHO_SAL = 16;

function scryptAsync(senha: string, sal: Buffer, tamanho: number, opcoes: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(senha.normalize("NFKC"), sal, tamanho, opcoes, (erro, chave) => (erro ? reject(erro) : resolve(chave))),
  );
}

function memoriaMaxima(n: number, r: number) {
  return 128 * n * r * 2;
}

export async function gerarHashSenha(senha: string): Promise<string> {
  const sal = randomBytes(TAMANHO_SAL);
  const hash = await scryptAsync(senha, sal, TAMANHO_HASH, { N, r: R, p: P, maxmem: memoriaMaxima(N, R) });
  return ["scrypt", N, R, P, sal.toString("base64"), hash.toString("base64")].join("$");
}

/** Confere a senha em tempo constante. Hash ausente ou malformado = senha incorreta. */
export async function verificarSenha(senha: string, gravado: string | null | undefined): Promise<boolean> {
  const partes = (gravado ?? "").split("$");
  if (partes.length !== 6 || partes[0] !== "scrypt") return false;
  const [n, r, p] = partes.slice(1, 4).map(Number);
  if (![n, r, p].every((x) => Number.isInteger(x) && x > 0) || n > 2 ** 20 || r > 32 || p > 16) return false;
  const sal = Buffer.from(partes[4], "base64");
  const esperado = Buffer.from(partes[5], "base64");
  if (sal.length === 0 || esperado.length === 0) return false;
  const calculado = await scryptAsync(senha, sal, esperado.length, { N: n, r, p, maxmem: memoriaMaxima(n, r) });
  return timingSafeEqual(calculado, esperado);
}

/**
 * Hash de uma senha aleatória: usado quando o e-mail não existe, para o login levar o
 * mesmo tempo nos dois casos (não revela quais e-mails têm conta).
 */
export const HASH_FICTICIO =
  "scrypt$32768$8$3$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(TAMANHO_HASH).toString("base64");
