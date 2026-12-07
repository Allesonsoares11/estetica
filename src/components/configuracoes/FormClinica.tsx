"use client";

import { useState } from "react";
import { salvarClinica } from "@/app/(app)/configuracoes/clinica/actions";
import { Button, Card, Input } from "@/components/ui";
import { NOMES_DIAS_SEMANA, type FaixaHorario, type HorarioFuncionamento } from "@/lib/financeiro/capacidade";
import { AvisoResultado } from "./Aviso";
import { erroDoCampo, useAcaoForm } from "./useAcao";

export type DadosClinicaForm = {
  nome: string;
  telefone: string;
  corPrimaria: string | null;
  aliquota: string;
  horario: HorarioFuncionamento | null;
};

export function FormClinica({ inicial }: { inicial: DadosClinicaForm }) {
  const { estado, pendente, onSubmit } = useAcaoForm(salvarClinica);
  const [usarPadrao, setUsarPadrao] = useState(inicial.corPrimaria === null);
  const [cor, setCor] = useState(inicial.corPrimaria ?? "#a8616d");

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Card titulo="Clínica">
        <div className="space-y-4">
          <Input
            name="nome"
            label="Nome da clínica"
            defaultValue={inicial.nome}
            required
            maxLength={120}
            autoComplete="organization"
            erro={erroDoCampo(estado, "nome")}
          />
          <Input
            name="telefone"
            label="Telefone / WhatsApp da clínica"
            type="tel"
            inputMode="tel"
            defaultValue={inicial.telefone}
            dica="Com DDD. Opcional."
            erro={erroDoCampo(estado, "telefone")}
          />
        </div>
      </Card>

      <Card titulo="Cor do sistema" descricao="A cor principal usada nos botões e destaques.">
        <div className="space-y-3">
          <label className="flex min-h-11 items-center gap-3 text-sm text-texto">
            <input
              type="checkbox"
              name="cor_padrao"
              checked={usarPadrao}
              onChange={(e) => setUsarPadrao(e.target.checked)}
              className="size-5 accent-[var(--primaria)]"
            />
            Usar a cor padrão do sistema
          </label>
          {!usarPadrao && (
            <div className="flex items-center gap-3">
              <input
                type="color"
                name="cor_primaria"
                value={cor}
                onChange={(e) => setCor(e.target.value)}
                aria-label="Escolher cor"
                className="h-12 w-16 cursor-pointer rounded-[var(--radius-campo)] border border-borda bg-superficie p-1"
              />
              <span className="font-mono text-sm text-texto-suave uppercase">{cor}</span>
            </div>
          )}
          {erroDoCampo(estado, "cor_primaria") && (
            <p className="text-sm text-perigo">{erroDoCampo(estado, "cor_primaria")}</p>
          )}
        </div>
      </Card>

      <Card
        titulo="Horário de funcionamento"
        descricao="Usado para avisar agendamentos fora do expediente e para estimar quanto dos custos fixos cada atendimento carrega."
      >
        <ul className="divide-y divide-borda">
          {NOMES_DIAS_SEMANA.map((nome, dia) => {
            const faixa = inicial.horario?.find((f) => f.dia === dia);
            return <LinhaDia key={dia} dia={dia} nome={nome} faixa={faixa} />;
          })}
        </ul>
        {erroDoCampo(estado, "horario") && (
          <p role="alert" className="mt-2 text-sm text-perigo">
            {erroDoCampo(estado, "horario")}
          </p>
        )}
      </Card>

      <Card titulo="Imposto">
        <Input
          name="aliquota"
          label="Alíquota de imposto sobre o faturamento (%)"
          inputMode="decimal"
          defaultValue={inicial.aliquota}
          className="max-w-40 text-right tabular-nums"
          erro={erroDoCampo(estado, "aliquota")}
          dica={
            <>
              Usada para calcular o lucro real de cada atendimento. Se você é Simples Nacional, use a alíquota que o
              contador te passou. Se não sabe, pergunte ao seu contador — deixe 0 enquanto isso.
            </>
          }
        />
      </Card>

      <AvisoResultado estado={estado} />
      <Button type="submit" tamanho="lg" bloco carregando={pendente} className="sm:w-auto">
        Salvar
      </Button>
    </form>
  );
}

function LinhaDia({ dia, nome, faixa }: { dia: number; nome: string; faixa?: FaixaHorario }) {
  const [aberto, setAberto] = useState(Boolean(faixa));
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
      <label className="flex min-h-11 w-32 items-center gap-2 text-sm font-medium text-texto">
        <input
          type="checkbox"
          name={`dia_${dia}_aberto`}
          checked={aberto}
          onChange={(e) => setAberto(e.target.checked)}
          className="size-5 accent-[var(--primaria)]"
        />
        {nome}
      </label>
      {aberto ? (
        <div className="flex items-center gap-2 text-sm text-texto-suave">
          <input
            type="time"
            name={`dia_${dia}_abre`}
            defaultValue={faixa?.abre ?? "09:00"}
            aria-label={`${nome}: abre às`}
            className="h-11 rounded-[var(--radius-campo)] border border-borda bg-superficie px-2 text-texto"
          />
          às
          <input
            type="time"
            name={`dia_${dia}_fecha`}
            defaultValue={faixa?.fecha ?? "18:00"}
            aria-label={`${nome}: fecha às`}
            className="h-11 rounded-[var(--radius-campo)] border border-borda bg-superficie px-2 text-texto"
          />
        </div>
      ) : (
        <span className="text-sm text-texto-suave">Fechado</span>
      )}
    </li>
  );
}
