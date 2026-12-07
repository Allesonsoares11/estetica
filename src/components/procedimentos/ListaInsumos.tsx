"use client";

import { FlaskConical, Pencil, Plus } from "lucide-react";
import { startTransition, useActionState, useEffect, useState, useTransition } from "react";
import { alterarAtivoInsumo, salvarInsumo } from "@/app/(app)/procedimentos/actions";
import { Badge, Button, EmptyState, Input, Modal, MoneyInput, Select } from "@/components/ui";
import { formatBRL } from "@/lib/money";
import { rotuloUnidade, UNIDADES_INSUMO } from "@/lib/procedimentos/custos";

export type InsumoItem = {
  id: string;
  nome: string;
  unidade: string;
  custo_unitario_centavos: number;
  ativo: boolean;
  usos: number;
};

export function ListaInsumos({ insumos }: { insumos: InsumoItem[] }) {
  const [editando, setEditando] = useState<InsumoItem | "novo" | null>(null);
  const [mostrarInativos, setMostrarInativos] = useState(false);
  const ativos = insumos.filter((i) => i.ativo);
  const inativos = insumos.filter((i) => !i.ativo);
  const lista = mostrarInativos ? inativos : ativos;

  return (
    <div className="space-y-4">
      <Button tamanho="lg" bloco className="sm:w-auto" onClick={() => setEditando("novo")}>
        <Plus className="size-5" aria-hidden /> Novo insumo
      </Button>

      {insumos.length === 0 ? (
        <EmptyState
          icone={FlaskConical}
          titulo="Nenhum insumo cadastrado"
          descricao="Cadastre os materiais que você usa (toxina, ácido, seringas, descartáveis…) com o valor que você paga. Assim cada procedimento mostra o custo de insumos."
        />
      ) : (
        <>
          {inativos.length > 0 && (
            <div className="inline-flex rounded-full bg-superficie-2 p-1" role="tablist" aria-label="Filtrar insumos">
              {[
                [false, `Ativos (${ativos.length})`],
                [true, `Desativados (${inativos.length})`],
              ].map(([valor, rotulo]) => (
                <button
                  key={String(valor)}
                  type="button"
                  role="tab"
                  aria-selected={mostrarInativos === valor}
                  onClick={() => setMostrarInativos(valor as boolean)}
                  className={
                    "h-10 rounded-full px-4 text-sm font-medium " +
                    (mostrarInativos === valor ? "bg-superficie text-texto shadow-sm" : "text-texto-suave")
                  }
                >
                  {rotulo as string}
                </button>
              ))}
            </div>
          )}
          {lista.length === 0 ? (
            <p className="text-sm text-texto-suave">Nenhum insumo ativo.</p>
          ) : (
            <ul className="divide-y divide-borda overflow-hidden rounded-[var(--radius-cartao)] border border-borda bg-superficie">
              {lista.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => setEditando(i)}
                    className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-superficie-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-texto">{i.nome}</p>
                      <p className="text-sm text-texto-suave">
                        {i.usos === 0
                          ? "Não usado em procedimentos"
                          : i.usos === 1
                            ? "Usado em 1 procedimento"
                            : `Usado em ${i.usos} procedimentos`}
                        {!i.ativo && (
                          <>
                            {" "}
                            <Badge>Desativado</Badge>
                          </>
                        )}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-medium text-texto tabular-nums">{formatBRL(i.custo_unitario_centavos)}</p>
                      <p className="text-xs text-texto-suave">por {rotuloUnidade(i.unidade)}</p>
                    </div>
                    <Pencil className="size-4 shrink-0 text-texto-suave" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {editando && (
        <FormInsumo
          key={editando === "novo" ? "novo" : editando.id}
          insumo={editando === "novo" ? undefined : editando}
          aoFechar={() => setEditando(null)}
        />
      )}
    </div>
  );
}

function FormInsumo({ insumo, aoFechar }: { insumo?: InsumoItem; aoFechar: () => void }) {
  const [estado, acao, enviando] = useActionState(salvarInsumo, null);
  const [erroAtivo, setErroAtivo] = useState<string | null>(null);
  const [alterando, iniciar] = useTransition();
  const campos = estado && !estado.ok ? (estado.campos ?? {}) : {};

  useEffect(() => {
    if (estado?.ok) aoFechar();
  }, [estado, aoFechar]);

  const unidades = [...UNIDADES_INSUMO];
  if (insumo && !unidades.some((u) => u.valor === insumo.unidade)) {
    unidades.push({ valor: insumo.unidade, rotulo: insumo.unidade });
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo={insumo ? "Editar insumo" : "Novo insumo"}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const dados = new FormData(e.currentTarget);
          startTransition(() => acao(dados));
        }}
      >
        {insumo && <input type="hidden" name="id" value={insumo.id} />}
        {estado && !estado.ok && (
          <p role="alert" className="rounded-[var(--radius-campo)] bg-perigo-suave px-3 py-2 text-sm text-perigo">
            {estado.erro}
          </p>
        )}
        <Input name="nome" label="Nome" required maxLength={120} defaultValue={insumo?.nome ?? ""} erro={campos.nome} />
        <Select
          name="unidade"
          label="Unidade"
          required
          opcoes={unidades}
          placeholder="Escolha…"
          defaultValue={insumo?.unidade ?? ""}
          erro={campos.unidade}
        />
        <MoneyInput
          name="custo_unitario_centavos"
          label="Quanto você paga por unidade"
          required
          valorInicial={insumo?.custo_unitario_centavos ?? null}
          erro={campos.custo_unitario_centavos}
          dica="Mudanças valem para os próximos atendimentos realizados."
        />
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variante="secundaria" tamanho="lg" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" tamanho="lg" carregando={enviando}>
            {insumo ? "Salvar" : "Cadastrar insumo"}
          </Button>
        </div>
      </form>

      {insumo && (
        <div className="mt-6 border-t border-borda pt-4">
          <Button
            variante={insumo.ativo ? "fantasma" : "secundaria"}
            tamanho="lg"
            bloco
            carregando={alterando}
            className={insumo.ativo ? "text-perigo" : undefined}
            onClick={() =>
              iniciar(async () => {
                setErroAtivo(null);
                const r = await alterarAtivoInsumo(insumo.id, !insumo.ativo);
                if (r.ok) aoFechar();
                else setErroAtivo(r.erro);
              })
            }
          >
            {insumo.ativo ? "Desativar insumo" : "Reativar insumo"}
          </Button>
          {insumo.ativo && insumo.usos > 0 && (
            <p className="mt-1 text-xs text-texto-suave">
              Desativar não remove o insumo dos procedimentos que já o usam; ele só deixa de aparecer para novos vínculos.
            </p>
          )}
          {erroAtivo && <p className="mt-1 text-sm text-perigo">{erroAtivo}</p>}
        </div>
      )}
    </Modal>
  );
}
