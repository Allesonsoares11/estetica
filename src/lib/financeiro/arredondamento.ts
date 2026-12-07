/**
 * Arredondamento de dinheiro — tudo em CENTAVOS INTEIROS.
 *
 * Regra única do módulo: "half-up" simétrico (meio centavo arredonda para longe do zero),
 * igual ao `round(numeric)` do Postgres, usado pelo banco para calcular taxas e comissões.
 *   0,5 -> 1   |   1,5 -> 2   |   -0,5 -> -1
 * Feito só com inteiros (sem float em reais) para não acumular erro binário.
 */

function exigirInteiro(valor: number, nome: string) {
  if (!Number.isSafeInteger(valor)) throw new RangeError(`${nome} precisa ser inteiro seguro (recebido ${valor}).`);
}

/** Divide dois inteiros arredondando half-up (para longe do zero no empate). */
export function dividirHalfUp(numerador: number, denominador: number): number {
  exigirInteiro(numerador, "numerador");
  exigirInteiro(denominador, "denominador");
  if (denominador === 0) throw new RangeError("Divisão por zero.");
  const negativo = numerador < 0 !== denominador < 0;
  const n = Math.abs(numerador);
  const d = Math.abs(denominador);
  const q = Math.floor(n / d);
  const resto = n - q * d;
  const resultado = resto * 2 >= d ? q + 1 : q;
  return negativo ? -resultado : resultado;
}

/** Aplica um percentual em basis points (1% = 100 bp) sobre centavos, half-up. */
export function percentualHalfUp(centavos: number, bp: number): number {
  exigirInteiro(centavos, "centavos");
  exigirInteiro(bp, "bp");
  return dividirHalfUp(centavos * bp, 10000);
}

/**
 * Reparte `total` centavos proporcionalmente aos `pesos` (inteiros >= 0) pelo método do
 * maior resto: cada parte recebe o piso da sua cota e os centavos que sobram vão, um a um,
 * para as maiores frações (empate: quem vem primeiro na lista). A soma das partes é
 * SEMPRE exatamente `total`. Se a soma dos pesos for 0, todas as partes são 0.
 */
export function repartirMaiorResto(total: number, pesos: number[]): number[] {
  exigirInteiro(total, "total");
  pesos.forEach((p) => {
    exigirInteiro(p, "peso");
    if (p < 0) throw new RangeError("Peso negativo.");
  });
  const somaPesos = pesos.reduce((a, b) => a + b, 0);
  if (somaPesos === 0 || total === 0) return pesos.map(() => 0);

  const sinal = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const partes = pesos.map((p) => Math.floor((abs * p) / somaPesos));
  const restos = pesos.map((p, i) => ({ i, resto: abs * p - partes[i] * somaPesos }));
  let sobra = abs - partes.reduce((a, b) => a + b, 0);
  restos.sort((a, b) => b.resto - a.resto || a.i - b.i);
  for (let k = 0; sobra > 0; k++, sobra--) partes[restos[k].i] += 1;
  return partes.map((p) => p * sinal);
}
