"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { useId, useRef, useState } from "react";
import { salvarModelo } from "@/app/(app)/configuracoes/mensagens/actions";
import { Button, Card, classesCampo } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  EXEMPLO_PREVIA,
  MODELOS_PADRAO,
  PLACEHOLDERS,
  placeholdersDesconhecidos,
  preencherMensagem,
  valoresDoLembrete,
} from "@/lib/lembretes/mensagem";
import { ROTULO_TIPO_LEMBRETE, type TipoLembrete } from "@/lib/rotulos";
import { AvisoResultado } from "./Aviso";
import { useAcaoForm } from "./useAcao";

const QUANDO: Record<TipoLembrete, string> = {
  confirmacao: "Enviada na véspera do horário agendado.",
  retorno: "Quando chega a data de retorno do procedimento.",
  feedback: "3 dias depois do atendimento.",
  aniversario: "No dia do aniversário da paciente.",
  inativa: "Quando a paciente está há 60 dias sem vir e sem horário marcado.",
};

export function EditorMensagem({
  tipo,
  textoInicial,
  nomeClinica,
}: {
  tipo: TipoLembrete;
  textoInicial: string;
  nomeClinica: string;
}) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [texto, setTexto] = useState(textoInicial);
  const { estado, pendente, onSubmit, limpar } = useAcaoForm(salvarModelo);

  const previa = preencherMensagem(texto, valoresDoLembrete({ ...EXEMPLO_PREVIA, nomeClinica }));
  const desconhecidos = placeholdersDesconhecidos(texto);
  const alterado = texto !== textoInicial;

  function inserir(chave: string) {
    const el = ref.current;
    const trecho = `{${chave}}`;
    if (!el) {
      setTexto((t) => t + trecho);
      return;
    }
    const inicio = el.selectionStart ?? texto.length;
    const fim = el.selectionEnd ?? texto.length;
    const novo = texto.slice(0, inicio) + trecho + texto.slice(fim);
    setTexto(novo);
    limpar();
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(inicio + trecho.length, inicio + trecho.length);
    });
  }

  return (
    <Card titulo={ROTULO_TIPO_LEMBRETE[tipo]} descricao={QUANDO[tipo]}>
      <form onSubmit={onSubmit} className="space-y-3">
        <input type="hidden" name="tipo" value={tipo} />
        <label htmlFor={id} className="sr-only">
          Texto da mensagem de {ROTULO_TIPO_LEMBRETE[tipo]}
        </label>
        <textarea
          id={id}
          ref={ref}
          name="texto"
          rows={4}
          maxLength={1000}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            limpar();
          }}
          className={cn(classesCampo, "h-auto py-2.5")}
        />
        <div className="flex flex-wrap gap-2" aria-label="Inserir informação automática">
          {PLACEHOLDERS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => inserir(p)}
              className="min-h-9 rounded-full border border-borda bg-superficie-2 px-3 font-mono text-xs text-texto hover:border-primaria"
            >
              {`{${p}}`}
            </button>
          ))}
        </div>

        {desconhecidos.length > 0 && (
          <p className="flex items-start gap-2 rounded-[var(--radius-campo)] bg-alerta-suave p-3 text-sm text-alerta">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              {desconhecidos.join(", ")} não {desconhecidos.length > 1 ? "são reconhecidos" : "é reconhecido"} e vai
              aparecer assim na mensagem. Confira se digitou certo.
            </span>
          </p>
        )}

        <div>
          <p className="mb-1 text-xs font-medium tracking-wide text-texto-suave uppercase">Como a paciente vai ler</p>
          <p className="rounded-[var(--radius-cartao)] bg-sucesso-suave p-3 text-sm whitespace-pre-line text-texto">
            {previa || "—"}
          </p>
        </div>

        <AvisoResultado estado={estado} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" carregando={pendente} disabled={!alterado}>
            Salvar
          </Button>
          {texto !== MODELOS_PADRAO[tipo] && (
            <Button
              variante="fantasma"
              onClick={() => {
                setTexto(MODELOS_PADRAO[tipo]);
                limpar();
              }}
            >
              <RotateCcw className="size-4" aria-hidden />
              Voltar ao texto padrão
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}
