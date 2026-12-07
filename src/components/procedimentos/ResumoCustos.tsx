import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import type { ResumoCustos as Resumo } from "@/lib/procedimentos/custos";

/**
 * Quadro informativo (só para a dona): custo de insumos e quanto sobra do preço que a
 * PRÓPRIA clínica cadastrou. Não sugere nem avalia preço.
 */
export function ResumoCustos({
  resumo,
  temComissao,
  compacto,
}: {
  resumo: Resumo;
  temComissao: boolean;
  compacto?: boolean;
}) {
  const negativo = resumo.sobraCentavos < 0;
  return (
    <div className={cn("rounded-[var(--radius-campo)] bg-superficie-2 text-sm", compacto ? "p-3" : "p-4")}>
      <dl className="space-y-1">
        <Linha rotulo="Preço cadastrado" valor={formatBRL(resumo.precoCentavos)} />
        <Linha rotulo="Custo de insumos" valor={`− ${formatBRL(resumo.insumosCentavos)}`} />
        <Linha
          rotulo={temComissao ? "Comissão do procedimento" : "Comissão"}
          valor={temComissao ? `− ${formatBRL(resumo.comissaoCentavos)}` : "a de cada profissional"}
        />
        <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-borda pt-2">
          <dt className="font-semibold text-texto">
            {temComissao ? "Sobra após insumos e comissão" : "Sobra após insumos (antes da comissão)"}
          </dt>
          <dd className={cn("font-semibold tabular-nums", negativo ? "text-perigo" : "text-texto")}>
            {formatBRL(resumo.sobraCentavos)}
          </dd>
        </div>
      </dl>
      {!compacto && (
        <p className="mt-2 text-xs text-texto-suave">
          Calculado só com os valores que você cadastrou. Ainda não inclui taxa da maquininha, impostos e custos fixos.
          {!temComissao && " Sem comissão específica: a comissão de cada profissional é descontada no atendimento."}
        </p>
      )}
    </div>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-texto-suave">{rotulo}</dt>
      <dd className="text-texto tabular-nums">{valor}</dd>
    </div>
  );
}
