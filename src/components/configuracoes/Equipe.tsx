"use client";

import { Mail, UserPlus } from "lucide-react";
import { useState, useTransition } from "react";
import { adicionarMembro, alterarAtivoMembro } from "@/app/(app)/configuracoes/equipe/actions";
import { Badge, Button, Card, Input, Select } from "@/components/ui";
import type { ResultadoAcao } from "@/lib/acoes";
import { NOMES_PAPEL, type Papel } from "@/lib/permissoes";
import { AvisoResultado } from "./Aviso";
import { erroDoCampo, useAcaoForm } from "./useAcao";

export type MembroView = {
  id: string;
  nome: string;
  papel: Papel;
  temLogin: boolean;
  ativo: boolean;
  comissao: string | null;
  souEu: boolean;
};

export function FormNovoMembro() {
  const { estado, pendente, onSubmit } = useAcaoForm(adicionarMembro, (form) => form.reset());
  return (
    <Card titulo="Adicionar pessoa sem login" descricao="Para quem só precisa aparecer na agenda e nas comissões.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Input name="nome" label="Nome" required maxLength={120} erro={erroDoCampo(estado, "nome")} />
        <Select
          name="papel"
          label="Função"
          defaultValue="profissional"
          opcoes={[
            { valor: "profissional", rotulo: NOMES_PAPEL.profissional },
            { valor: "recepcao", rotulo: NOMES_PAPEL.recepcao },
          ]}
          erro={erroDoCampo(estado, "papel")}
        />
        <Input
          name="comissao"
          label="Comissão padrão (%)"
          inputMode="decimal"
          className="max-w-40 text-right tabular-nums"
          dica="Opcional. O quanto ela recebe de cada atendimento. Dá para ajustar por procedimento em Comissões."
          erro={erroDoCampo(estado, "comissao")}
        />
        <AvisoResultado estado={estado} />
        <Button type="submit" tamanho="lg" bloco carregando={pendente}>
          <UserPlus className="size-5" aria-hidden />
          Adicionar
        </Button>
        <Button variante="secundaria" tamanho="lg" bloco disabled title="Em breve">
          <Mail className="size-5" aria-hidden />
          Convidar por e-mail (em breve)
        </Button>
      </form>
    </Card>
  );
}

export function ListaEquipe({ membros }: { membros: MembroView[] }) {
  const [estado, setEstado] = useState<ResultadoAcao | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  function alternar(m: MembroView) {
    if (
      m.ativo &&
      !window.confirm(`Desativar ${m.nome}? Ela sai da agenda${m.temLogin ? " e perde o acesso ao sistema" : ""}.`)
    ) {
      return;
    }
    setOcupado(m.id);
    iniciar(async () => {
      try {
        setEstado(await alterarAtivoMembro(m.id, !m.ativo));
      } catch {
        setEstado({ ok: false, erro: "Não foi possível salvar. Tente novamente." });
      } finally {
        setOcupado(null);
      }
    });
  }

  return (
    <div className="space-y-3">
      <AvisoResultado estado={estado} />
      <ul className="divide-y divide-borda rounded-[var(--radius-cartao)] border border-borda bg-superficie">
        {membros.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className={m.ativo ? "font-medium text-texto" : "font-medium text-texto-suave line-through"}>
                {m.nome} {m.souEu && <span className="text-sm font-normal text-texto-suave">(você)</span>}
              </p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Badge tom={m.papel === "dona" ? "primaria" : "neutro"}>{NOMES_PAPEL[m.papel]}</Badge>
                <Badge tom={m.temLogin ? "info" : "neutro"}>{m.temLogin ? "Com login" : "Sem login"}</Badge>
                {m.comissao && <Badge tom="neutro">Comissão {m.comissao}</Badge>}
                {!m.ativo && <Badge tom="alerta">Desativada</Badge>}
              </div>
            </div>
            {!m.souEu && (
              <Button
                variante={m.ativo ? "secundaria" : "primaria"}
                carregando={ocupado === m.id}
                onClick={() => alternar(m)}
              >
                {m.ativo ? "Desativar" : "Reativar"}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
