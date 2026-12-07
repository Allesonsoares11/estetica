import { nomeDoMesTitulo } from "@/lib/datas";
import type { PontoSerie } from "@/lib/financeiro/lucro";
import { mesCurto } from "@/lib/financeiro/meses";
import { formatBRL } from "@/lib/money";
import { Valor } from "./basicos";

type Medida = { chave: "faturamento" | "lucro" | "caixa"; titulo: string; dica: string };

const MEDIDAS: Medida[] = [
  { chave: "faturamento", titulo: "Faturamento", dica: "atendimentos realizados" },
  { chave: "lucro", titulo: "Lucro do mês", dica: "faturamento menos todos os custos" },
  { chave: "caixa", titulo: "Sobrou no caixa", dica: "entrou menos taxas e tudo que saiu" },
];

const L = 300; // largura do viewBox
const A = 120; // altura do viewBox
const M = { topo: 8, base: 20, esq: 4, dir: 4 };

/** Caminho de uma barra com cantos arredondados (4px) só na ponta oposta à linha do zero. */
function barra(x: number, w: number, y0: number, y1: number): string {
  const altura = Math.abs(y1 - y0);
  if (altura < 0.5) return "";
  const r = Math.min(4, w / 2, altura);
  if (y1 < y0) {
    // para cima
    return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + r}V${y0}Z`;
  }
  return `M${x},${y0}V${y1 - r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 - r}V${y0}Z`;
}

/**
 * Faturamento x lucro real x caixa dos últimos meses, em três gráficos pequenos lado a lado
 * com a MESMA escala (dá para comparar a altura das barras entre eles). Barras negativas
 * (prejuízo/caixa no vermelho) descem abaixo da linha do zero.
 */
export function GraficoMensal({ serie }: { serie: PontoSerie[] }) {
  const valores = serie.flatMap((p) => [p.faturamento, p.lucro, p.caixa]);
  const max = Math.max(0, ...valores);
  const min = Math.min(0, ...valores);
  const faixa = max - min || 1;
  const alturaUtil = A - M.topo - M.base;
  const y = (v: number) => M.topo + ((max - v) / faixa) * alturaUtil;
  const zero = y(0);
  const passo = (L - M.esq - M.dir) / Math.max(1, serie.length);
  const largura = Math.min(28, passo * 0.6);

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-3">
        {MEDIDAS.map((m) => {
          const ultimo = serie[serie.length - 1];
          return (
            <figure key={m.chave} className="min-w-0">
              <figcaption className="mb-1 flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium">{m.titulo}</span>
                {ultimo && <Valor centavos={ultimo[m.chave]} className="text-sm font-semibold" />}
              </figcaption>
              <p className="mb-2 text-xs text-texto-suave">{m.dica}</p>
              <svg viewBox={`0 0 ${L} ${A}`} className="h-auto w-full" role="img" aria-label={`${m.titulo} por mês`}>
                <line x1={M.esq} x2={L - M.dir} y1={zero} y2={zero} className="stroke-borda" strokeWidth={1} />
                {serie.map((p, i) => {
                  const v = p[m.chave];
                  const x = M.esq + i * passo + (passo - largura) / 2;
                  const d = barra(x, largura, zero, y(v));
                  return (
                    <g key={p.mes}>
                      <title>{`${nomeDoMesTitulo(p.mes)}: ${formatBRL(v)}`}</title>
                      {/* área de toque maior que a barra, para o tooltip */}
                      <rect x={M.esq + i * passo} y={0} width={passo} height={A - M.base + 4} fill="transparent" />
                      {d && (
                        <path
                          d={d}
                          className={
                            v < 0 ? "fill-perigo" : i === serie.length - 1 ? "fill-primaria" : "fill-primaria/45"
                          }
                        />
                      )}
                      <text
                        x={M.esq + i * passo + passo / 2}
                        y={A - 5}
                        textAnchor="middle"
                        className="fill-texto-suave"
                        fontSize={10}
                      >
                        {mesCurto(p.mes)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </figure>
          );
        })}
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer py-2 text-texto-suave">Ver em tabela</summary>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-right">
            <thead className="text-xs text-texto-suave">
              <tr>
                <th className="py-1 text-left font-medium">Mês</th>
                {MEDIDAS.map((m) => (
                  <th key={m.chave} className="py-1 font-medium">
                    {m.titulo}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {serie.map((p) => (
                <tr key={p.mes} className="border-t border-borda">
                  <td className="py-1.5 text-left">{nomeDoMesTitulo(p.mes)}</td>
                  {MEDIDAS.map((m) => (
                    <td key={m.chave} className="py-1.5">
                      <Valor centavos={p[m.chave]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
