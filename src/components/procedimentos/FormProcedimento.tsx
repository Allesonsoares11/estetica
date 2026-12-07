"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useErrosDeCampo } from "@/components/ui/useErrosDeCampo";
import { startTransition, useActionState, useState } from "react";
import { salvarProcedimento } from "@/app/(app)/procedimentos/actions";
import { Button, classesBotao, classesCampo, Input, MoneyInput, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatBRL, formatPercentual, parsePercentual } from "@/lib/money";
import {
  custoItemCentavos,
  formatarQuantidade,
  parseQuantidade,
  resumoCustos,
  rotuloUnidade,
} from "@/lib/procedimentos/custos";
import { ResumoCustos } from "./ResumoCustos";

export type InsumoOpcao = {
  id: string;
  nome: string;
  unidade: string;
  custo_unitario_centavos: number;
  ativo: boolean;
};

export type ProcedimentoForm = {
  id: string;
  nome: string;
  descricao: string | null;
  preco_centavos: number;
  duracao_min: number;
  dias_retorno: number | null;
  comissao_bp: number | null;
  ficha: Array<{ insumo_id: string; quantidade: number }>;
};

type LinhaFicha = { chave: number; insumo_id: string; quantidade: string };

let proximaChave = 1;
const novaLinha = (insumo_id = "", quantidade = ""): LinhaFicha => ({ chave: proximaChave++, insumo_id, quantidade });

export function FormProcedimento({
  procedimento,
  insumos,
}: {
  procedimento?: ProcedimentoForm;
  insumos: InsumoOpcao[];
}) {
  const [estado, acao, enviando] = useActionState(salvarProcedimento, null);
  // Erro de cada campo some assim que a usuária edita o campo.
  const { campos, onChange: limparErroDoCampo } = useErrosDeCampo(estado);

  // Preço começa VAZIO em um cadastro novo: o valor é sempre definido pela clínica.
  const [preco, setPreco] = useState<number | null>(procedimento?.preco_centavos ?? null);
  const [comissao, setComissao] = useState(
    procedimento?.comissao_bp != null ? formatPercentual(procedimento.comissao_bp).replace("%", "") : "",
  );
  const [ficha, setFicha] = useState<LinhaFicha[]>(() =>
    procedimento?.ficha.length
      ? procedimento.ficha.map((f) => novaLinha(f.insumo_id, formatarQuantidade(f.quantidade)))
      : [],
  );

  const porId = new Map(insumos.map((i) => [i.id, i]));
  const itensValidos = ficha.flatMap((l) => {
    const insumo = porId.get(l.insumo_id);
    const q = parseQuantidade(l.quantidade);
    return insumo && q ? [{ custoUnitarioCentavos: insumo.custo_unitario_centavos, quantidade: q }] : [];
  });
  const comissaoBp = comissao.trim() === "" ? null : parsePercentual(comissao);
  const resumo = preco !== null ? resumoCustos(preco, itensValidos, comissaoBp) : null;

  const atualizar = (chave: number, mudanca: Partial<LinhaFicha>) =>
    setFicha((f) => f.map((l) => (l.chave === chave ? { ...l, ...mudanca } : l)));

  const usados = new Set(ficha.map((l) => l.insumo_id));

  return (
    <form
      onChange={limparErroDoCampo}
      className="space-y-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        startTransition(() => acao(dados));
      }}
    >
      {procedimento && <input type="hidden" name="id" value={procedimento.id} />}
      <input
        type="hidden"
        name="ficha"
        value={JSON.stringify(ficha.map((l) => ({ insumo_id: l.insumo_id, quantidade: l.quantidade })))}
      />

      {estado && !estado.ok && (!estado.campos || Object.keys(campos).length > 0) && (
        <div role="alert" className="rounded-[var(--radius-campo)] bg-perigo-suave px-3 py-2 text-sm text-perigo">
          {estado.erro}
        </div>
      )}

      <Input
        name="nome"
        label="Nome do procedimento"
        required
        maxLength={120}
        defaultValue={procedimento?.nome ?? ""}
        erro={campos.nome}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <MoneyInput
          name="preco_centavos"
          label="Preço cobrado pela sua clínica"
          required
          valorInicial={procedimento?.preco_centavos ?? null}
          aoMudar={setPreco}
          erro={campos.preco_centavos}
        />
        <Input
          name="duracao_min"
          label="Duração (minutos)"
          type="number"
          inputMode="numeric"
          min={5}
          max={720}
          step={5}
          required
          defaultValue={procedimento?.duracao_min ?? 60}
          erro={campos.duracao_min}
          dica="Usada para reservar o horário na agenda."
        />
        <Input
          name="dias_retorno"
          label="Dias para retorno (opcional)"
          type="number"
          inputMode="numeric"
          min={1}
          max={3650}
          placeholder="Ex.: 120"
          defaultValue={procedimento?.dias_retorno ?? ""}
          erro={campos.dias_retorno}
          dica="Gera um lembrete de retorno depois do atendimento."
        />
        <Input
          name="comissao"
          label="Comissão específica (%) — opcional"
          inputMode="decimal"
          value={comissao}
          onChange={(e) => setComissao(e.target.value.replace(/[^\d.,]/g, ""))}
          erro={campos.comissao}
          dica="Vale para qualquer profissional neste procedimento. Em branco: usa a comissão de cada profissional."
        />
      </div>

      <Textarea name="descricao" label="Descrição (opcional)" rows={2} defaultValue={procedimento?.descricao ?? ""} />

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium text-texto">Insumos usados em cada atendimento</legend>
        {insumos.length === 0 ? (
          <p className="rounded-[var(--radius-campo)] bg-superficie-2 px-3 py-3 text-sm text-texto-suave">
            Nenhum insumo cadastrado.{" "}
            <Link href="/procedimentos/insumos" className="font-medium text-primaria underline">
              Cadastrar insumos
            </Link>{" "}
            para calcular o custo de cada atendimento.
          </p>
        ) : (
          <>
            {ficha.length === 0 && (
              <p className="text-sm text-texto-suave">Nenhum insumo adicionado. Toque em “Adicionar insumo”.</p>
            )}
            <ul className="space-y-2">
              {ficha.map((l) => {
                const insumo = porId.get(l.insumo_id);
                const qInvalida = l.quantidade.trim() !== "" && parseQuantidade(l.quantidade) === null;
                return (
                  <li key={l.chave} className="rounded-[var(--radius-campo)] border border-borda p-2">
                    <div className="flex gap-2">
                      <select
                        aria-label="Insumo"
                        value={l.insumo_id}
                        onChange={(e) => atualizar(l.chave, { insumo_id: e.target.value })}
                        className={cn(classesCampo, "min-w-0 flex-1")}
                      >
                        <option value="">Escolha o insumo…</option>
                        {insumos
                          .filter((i) => i.ativo || i.id === l.insumo_id)
                          .map((i) => (
                            <option key={i.id} value={i.id} disabled={usados.has(i.id) && i.id !== l.insumo_id}>
                              {i.nome}
                              {!i.ativo ? " (inativo)" : ""}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setFicha((f) => f.filter((x) => x.chave !== l.chave))}
                        className="flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-campo)] text-perigo hover:bg-perigo-suave"
                        aria-label="Remover insumo"
                      >
                        <Trash2 className="size-5" />
                      </button>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        aria-label="Quantidade"
                        inputMode="decimal"
                        placeholder="Quantidade"
                        value={l.quantidade}
                        onChange={(e) => atualizar(l.chave, { quantidade: e.target.value.replace(/[^\d.,]/g, "") })}
                        aria-invalid={qInvalida || undefined}
                        className={cn(classesCampo, "w-32 text-right tabular-nums")}
                      />
                      <span className="text-sm text-texto-suave">
                        {insumo ? rotuloUnidade(insumo.unidade) : ""}
                        {insumo && parseQuantidade(l.quantidade) !== null && (
                          <>
                            {" · "}
                            <span className="tabular-nums">
                              {formatBRL(
                                custoItemCentavos(insumo.custo_unitario_centavos, parseQuantidade(l.quantidade)!),
                              )}
                            </span>
                          </>
                        )}
                      </span>
                    </div>
                    {qInvalida && <p className="mt-1 text-sm text-perigo">Quantidade inválida.</p>}
                  </li>
                );
              })}
            </ul>
            <Button variante="secundaria" onClick={() => setFicha((f) => [...f, novaLinha()])}>
              <Plus className="size-4" aria-hidden /> Adicionar insumo
            </Button>
          </>
        )}
        {campos.ficha && <p className="text-sm text-perigo">{campos.ficha}</p>}
      </fieldset>

      {resumo && <ResumoCustos resumo={resumo} temComissao={comissaoBp !== null} />}

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Link href="/procedimentos" className={classesBotao({ variante: "secundaria", tamanho: "lg" })}>
          Cancelar
        </Link>
        <Button type="submit" tamanho="lg" carregando={enviando}>
          {procedimento ? "Salvar alterações" : "Cadastrar procedimento"}
        </Button>
      </div>
    </form>
  );
}
