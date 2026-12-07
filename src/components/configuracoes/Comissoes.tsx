"use client";

import { Trash2 } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { removerExcecao, salvarComissoesPadrao, salvarExcecao } from "@/app/(app)/configuracoes/comissoes/actions";
import { Button, Card, classesCampo, EmptyState, Input, Select } from "@/components/ui";
import type { ResultadoAcao } from "@/lib/acoes";
import { cn } from "@/lib/cn";
import { AvisoResultado } from "./Aviso";
import { erroDoCampo, useAcaoForm } from "./useAcao";

export type PessoaComissao = { id: string; nome: string; papel: string; padrao: string };
export type ExcecaoView = { id: string; pessoa: string; procedimento: string; comissao: string };

function CampoPercentual({
  nome,
  rotulo,
  sub,
  valor,
  erro,
}: {
  nome: string;
  rotulo: string;
  sub: string;
  valor: string;
  erro?: string;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <label htmlFor={id} className="min-w-0 text-sm">
        <span className="block font-medium text-texto">{rotulo}</span>
        <span className="block text-xs text-texto-suave">{sub}</span>
        {erro && <span className="block text-xs text-perigo">{erro}</span>}
      </label>
      <div className="relative w-28 shrink-0">
        <input
          id={id}
          name={nome}
          inputMode="decimal"
          autoComplete="off"
          defaultValue={valor}
          aria-invalid={erro ? true : undefined}
          className={cn(classesCampo, "pr-8 text-right tabular-nums")}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-texto-suave">%</span>
      </div>
    </div>
  );
}

export function FormComissoesPadrao({ pessoas }: { pessoas: PessoaComissao[] }) {
  const { estado, pendente, onSubmit } = useAcaoForm(salvarComissoesPadrao);
  return (
    <Card
      titulo="Comissão padrão de cada pessoa"
      descricao="Vale para todos os procedimentos, menos as exceções abaixo."
    >
      {pessoas.length === 0 ? (
        <p className="text-sm text-texto-suave">Ninguém ativo na equipe.</p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="divide-y divide-borda">
            {pessoas.map((p) => (
              <CampoPercentual
                key={p.id}
                nome={`padrao_${p.id}`}
                rotulo={p.nome}
                sub={p.papel}
                valor={p.padrao}
                erro={erroDoCampo(estado, `padrao_${p.id}`)}
              />
            ))}
          </div>
          <AvisoResultado estado={estado} />
          <Button type="submit" tamanho="lg" bloco carregando={pendente} className="sm:w-auto">
            Salvar comissões
          </Button>
        </form>
      )}
    </Card>
  );
}

export function Excecoes({
  excecoes,
  pessoas,
  procedimentos,
}: {
  excecoes: ExcecaoView[];
  pessoas: Array<{ id: string; nome: string }>;
  procedimentos: Array<{ id: string; nome: string }>;
}) {
  const { estado, pendente, onSubmit } = useAcaoForm(salvarExcecao, (form) => form.reset());
  const [estadoRemocao, setEstadoRemocao] = useState<ResultadoAcao | null>(null);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  function remover(id: string) {
    setRemovendo(id);
    iniciar(async () => {
      try {
        setEstadoRemocao(await removerExcecao(id));
      } catch {
        setEstadoRemocao({ ok: false, erro: "Não foi possível remover. Tente novamente." });
      } finally {
        setRemovendo(null);
      }
    });
  }

  return (
    <Card
      titulo="Exceções por procedimento"
      descricao="Ex.: a mesma profissional ganha um percentual diferente em um procedimento específico."
    >
      <div className="space-y-5">
        <AvisoResultado estado={estadoRemocao} />
        {excecoes.length === 0 ? (
          <EmptyState
            titulo="Nenhuma exceção"
            descricao="Todos os procedimentos usam a comissão padrão."
            className="py-6"
          />
        ) : (
          <ul className="divide-y divide-borda">
            {excecoes.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium text-texto">{e.procedimento}</p>
                  <p className="text-texto-suave">{e.pessoa}</p>
                </div>
                <span className="text-sm font-medium text-texto tabular-nums">{e.comissao}</span>
                <Button
                  variante="fantasma"
                  aria-label={`Remover exceção de ${e.pessoa} em ${e.procedimento}`}
                  carregando={removendo === e.id}
                  onClick={() => remover(e.id)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={onSubmit} className="space-y-3 border-t border-borda pt-4" noValidate>
          <p className="text-sm font-medium text-texto">Nova exceção</p>
          <Select
            name="membro_id"
            label="Pessoa"
            defaultValue=""
            placeholder="Escolha..."
            opcoes={[
              { valor: "todas", rotulo: "Todas as pessoas" },
              ...pessoas.map((p) => ({ valor: p.id, rotulo: p.nome })),
            ]}
            erro={erroDoCampo(estado, "membro_id")}
          />
          <Select
            name="procedimento_id"
            label="Procedimento"
            defaultValue=""
            placeholder="Escolha..."
            opcoes={procedimentos.map((p) => ({ valor: p.id, rotulo: p.nome }))}
            erro={erroDoCampo(estado, "procedimento_id")}
          />
          <Input
            name="comissao"
            label="Comissão (%)"
            inputMode="decimal"
            className="max-w-40 text-right tabular-nums"
            erro={erroDoCampo(estado, "comissao")}
          />
          <AvisoResultado estado={estado} />
          <Button type="submit" tamanho="lg" bloco carregando={pendente} className="sm:w-auto">
            Salvar exceção
          </Button>
        </form>
      </div>
    </Card>
  );
}
