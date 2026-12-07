"use client";

import { Clock } from "lucide-react";
import { useState } from "react";
import { salvarAgendamento, type DadosAgendamento, type PacienteResumo } from "@/app/(app)/agenda/actions";
import { Button, Input, MoneyInput, Select, Textarea } from "@/components/ui";
import { somarMinutosHora } from "@/lib/agenda/regras";
import { expedienteDoDia, foraDoExpediente, type HorarioFuncionamento } from "@/lib/financeiro/capacidade";
import { formatBRL } from "@/lib/money";
import { BuscaPaciente } from "./BuscaPaciente";
import type { OpcaoProcedimento, OpcaoProfissional } from "./tipos";
import { erroCampo, useAcaoFormulario } from "./useAcaoFormulario";

export type ValoresAgendamento = {
  id?: string;
  paciente: PacienteResumo | null;
  procedimentoId: string;
  profissionalId: string;
  data: string;
  hora: string;
  duracao: number | null;
  valor: number | null;
  observacoes: string;
};

/** Formulário de novo agendamento e de reagendamento (quando `inicial.id` existe). */
export function FormAgendamento({
  inicial,
  procedimentos,
  profissionais,
  podeForcar,
  horario,
  aoConcluir,
  aoCancelar,
}: {
  inicial: ValoresAgendamento;
  procedimentos: OpcaoProcedimento[];
  profissionais: OpcaoProfissional[];
  podeForcar: boolean;
  /** Horário de funcionamento: só para AVISAR (não bloqueia) agendamento fora do expediente. */
  horario: HorarioFuncionamento | null;
  aoConcluir: (dados: DadosAgendamento) => void;
  aoCancelar: () => void;
}) {
  const editando = Boolean(inicial.id);
  const [paciente, setPaciente] = useState<PacienteResumo | null>(inicial.paciente);
  const [procedimentoId, setProcedimentoId] = useState(inicial.procedimentoId);
  const [hora, setHora] = useState(inicial.hora);
  const [data, setData] = useState(inicial.data);
  const [duracao, setDuracao] = useState(inicial.duracao ? String(inicial.duracao) : "");
  const [valor, setValor] = useState<{ centavos: number | null; versao: number }>({
    centavos: inicial.valor,
    versao: 0,
  });
  const [forcar, setForcar] = useState(false);

  const { estado, pendente, onSubmit } = useAcaoFormulario(salvarAgendamento, (r) => r.dados && aoConcluir(r.dados));
  const conflito = estado && !estado.ok && estado.campos?.conflito === "1";
  const procedimento = procedimentos.find((p) => p.id === procedimentoId);
  const fimPrevisto = somarMinutosHora(hora, Number(duracao));
  const fora = foraDoExpediente(data, hora, Number(duracao), horario);
  const expediente = expedienteDoDia(data, horario);

  function escolherProcedimento(id: string) {
    setProcedimentoId(id);
    const p = procedimentos.find((x) => x.id === id);
    if (p) {
      setDuracao(String(p.duracao_min));
      // Preço cadastrado pela própria clínica (editável — ex.: desconto).
      setValor((v) => ({ centavos: p.preco_centavos, versao: v.versao + 1 }));
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {inicial.id && <input type="hidden" name="id" value={inicial.id} />}

      {editando ? (
        <div>
          <p className="text-sm font-medium text-texto">Paciente</p>
          <p className="text-texto">{paciente?.nome}</p>
        </div>
      ) : (
        <BuscaPaciente selecionada={paciente} aoSelecionar={setPaciente} erro={erroCampo(estado, "paciente_id")} />
      )}

      <Select
        label="Procedimento"
        name="procedimento_id"
        required
        placeholder="Escolha o procedimento"
        value={procedimentoId}
        onChange={(e) => escolherProcedimento(e.target.value)}
        opcoes={procedimentos.map((p) => ({ valor: p.id, rotulo: p.nome }))}
        erro={erroCampo(estado, "procedimento_id")}
      />

      <Select
        label="Quem vai atender"
        name="profissional_id"
        required
        placeholder="Escolha a profissional"
        defaultValue={inicial.profissionalId}
        opcoes={profissionais.map((p) => ({ valor: p.id, rotulo: p.nome }))}
        erro={erroCampo(estado, "profissional_id")}
      />

      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Dia"
          name="data"
          type="date"
          required
          value={data}
          onChange={(e) => setData(e.target.value)}
          erro={erroCampo(estado, "data")}
        />
        <Input
          label="Horário"
          name="hora"
          type="time"
          required
          step={300}
          value={hora}
          onChange={(e) => setHora(e.target.value)}
          erro={erroCampo(estado, "hora")}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Duração (min)"
          name="duracao"
          type="number"
          inputMode="numeric"
          min={5}
          max={720}
          step={5}
          required
          value={duracao}
          onChange={(e) => setDuracao(e.target.value)}
          erro={erroCampo(estado, "duracao")}
        />
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-texto">Termina às</p>
          <p className="flex h-11 items-center gap-2 rounded-[var(--radius-campo)] bg-superficie-2 px-3 tabular-nums text-texto">
            <Clock className="size-4 text-texto-suave" aria-hidden />
            {fimPrevisto ?? "—"}
          </p>
        </div>
      </div>

      {fora && (
        <p
          role="status"
          className="rounded-[var(--radius-campo)] border border-alerta/40 bg-alerta-suave p-3 text-sm text-texto"
        >
          Atenção: este horário fica fora do expediente da clínica
          {expediente === "fechado" ? " (a clínica não abre neste dia)" : ` (neste dia: ${expediente})`}. Dá para
          agendar mesmo assim.
        </p>
      )}

      <MoneyInput
        key={valor.versao}
        label="Valor fechado"
        name="valor"
        required
        valorInicial={valor.centavos}
        aoMudar={(c) => setValor((v) => ({ ...v, centavos: c }))}
        erro={erroCampo(estado, "valor")}
        dica={
          procedimento
            ? valor.centavos !== null && valor.centavos !== procedimento.preco_centavos
              ? `Preço da tabela: ${formatBRL(procedimento.preco_centavos)}. Valor alterado (ex.: desconto).`
              : "Preço da sua tabela. Pode alterar se der desconto."
            : "Escolha o procedimento para preencher com o preço da sua tabela."
        }
      />

      <Textarea label="Observações" name="observacoes" defaultValue={inicial.observacoes} rows={2} />

      {estado && !estado.ok && (
        <div role="alert" className="rounded-[var(--radius-campo)] bg-perigo-suave p-3 text-sm text-perigo">
          {estado.erro}
        </div>
      )}

      {conflito && podeForcar && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-campo)] border border-alerta/40 bg-alerta-suave px-3 py-2 text-sm text-texto">
          <input
            type="checkbox"
            name="forcar"
            value="1"
            checked={forcar}
            onChange={(e) => setForcar(e.target.checked)}
            className="size-5 accent-[var(--primaria)]"
          />
          Encaixar mesmo assim (a profissional terá dois atendimentos no mesmo horário)
        </label>
      )}

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <Button variante="secundaria" tamanho="lg" onClick={aoCancelar} className="sm:w-auto" bloco>
          Voltar
        </Button>
        <Button type="submit" tamanho="lg" carregando={pendente} className="sm:w-auto" bloco>
          {editando ? "Salvar alterações" : "Agendar"}
        </Button>
      </div>
    </form>
  );
}
