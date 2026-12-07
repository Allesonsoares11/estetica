"use client";

import { ShieldCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useErrosDeCampo } from "@/components/ui/useErrosDeCampo";
import { startTransition, useActionState, useState } from "react";
import { salvarPaciente } from "@/app/(app)/pacientes/actions";
import { Button, classesBotao, Input, Textarea } from "@/components/ui";
import { formatarData } from "@/lib/datas";
import { formatarCPF, mascaraCPF } from "@/lib/pacientes/cpf";
import { mascaraTelefone } from "@/lib/pacientes/validacao";

export type PacienteForm = {
  id: string;
  nome: string;
  telefone: string | null;
  email: string | null;
  data_nascimento: string | null;
  cpf: string | null;
  observacoes: string | null;
  consentimento_lgpd_em: string | null;
};

export function FormPaciente({ paciente, hoje }: { paciente?: PacienteForm; hoje: string }) {
  const [estado, acao, enviando] = useActionState(salvarPaciente, null);
  const [telefone, setTelefone] = useState(() => mascaraTelefone(paciente?.telefone ?? ""));
  const [cpf, setCpf] = useState(() => (paciente?.cpf ? formatarCPF(paciente.cpf) : ""));
  // Erro de cada campo some assim que a usuária edita o campo.
  const { campos, onChange: limparErroDoCampo } = useErrosDeCampo(estado);
  const pedirConfirmacaoDuplicado = campos.confirmar_duplicado === "1";
  const cancelarHref = paciente ? `/pacientes/${paciente.id}` : "/pacientes";

  return (
    <form
      onChange={limparErroDoCampo}
      className="space-y-5"
      noValidate
      onSubmit={(e) => {
        // Envio manual: evita o reset automático do formulário (React 19) quando há erro de validação.
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        startTransition(() => acao(dados));
      }}
    >
      {paciente && <input type="hidden" name="id" value={paciente.id} />}
      {pedirConfirmacaoDuplicado && <input type="hidden" name="confirmar_duplicado" value="1" />}

      {estado && !estado.ok && (!estado.campos || Object.keys(campos).length > 0) && (
        <div role="alert" className="rounded-[var(--radius-campo)] bg-perigo-suave px-3 py-2 text-sm text-perigo">
          {estado.erro}
        </div>
      )}

      <Input
        name="nome"
        label="Nome completo"
        required
        autoComplete="off"
        defaultValue={paciente?.nome ?? ""}
        erro={campos.nome}
        maxLength={150}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          name="telefone"
          label="Telefone (WhatsApp)"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder="(11) 98765-4321"
          value={telefone}
          onChange={(e) => setTelefone(mascaraTelefone(e.target.value))}
          erro={campos.telefone}
          dica="Com DDD. Usado para lembretes pelo WhatsApp."
        />
        <Input
          name="email"
          label="E-mail"
          type="email"
          inputMode="email"
          autoComplete="off"
          defaultValue={paciente?.email ?? ""}
          erro={campos.email}
        />
        <Input
          name="data_nascimento"
          label="Data de nascimento"
          type="date"
          max={hoje}
          min="1900-01-01"
          defaultValue={paciente?.data_nascimento ?? ""}
          erro={campos.data_nascimento}
          dica="Para lembrar do aniversário."
        />
        <Input
          name="cpf"
          label="CPF (opcional)"
          inputMode="numeric"
          autoComplete="off"
          placeholder="000.000.000-00"
          value={cpf}
          onChange={(e) => setCpf(mascaraCPF(e.target.value))}
          erro={campos.cpf}
        />
      </div>

      <div className="rounded-[var(--radius-cartao)] border border-alerta/40 bg-alerta-suave p-3">
        <Textarea
          name="observacoes"
          rows={4}
          label={
            <span className="flex items-center gap-1.5 text-alerta">
              <TriangleAlert className="size-4" aria-hidden />
              Alergias, contraindicações e observações
            </span>
          }
          dica="Fica em destaque na ficha da paciente. Ex.: alergia a lidocaína, gestante, uso de anticoagulante."
          defaultValue={paciente?.observacoes ?? ""}
          erro={campos.observacoes}
        />
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-cartao)] border border-borda bg-superficie p-3">
        <input
          type="checkbox"
          name="consentimento_lgpd"
          defaultChecked={Boolean(paciente?.consentimento_lgpd_em)}
          className="mt-0.5 size-6 shrink-0 accent-primaria"
        />
        <span className="text-sm">
          <span className="flex items-center gap-1.5 font-medium text-texto">
            <ShieldCheck className="size-4 text-sucesso" aria-hidden />
            Paciente autorizou o uso dos dados para atendimento
          </span>
          <span className="mt-0.5 block text-texto-suave">
            {paciente?.consentimento_lgpd_em
              ? `Autorização registrada em ${formatarData(paciente.consentimento_lgpd_em)}.`
              : "Consentimento LGPD. Ao marcar, a data de hoje fica registrada."}
          </span>
        </span>
      </label>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Link href={cancelarHref} className={classesBotao({ variante: "secundaria", tamanho: "lg" })}>
          Cancelar
        </Link>
        <Button type="submit" tamanho="lg" carregando={enviando}>
          {pedirConfirmacaoDuplicado ? "Salvar mesmo assim" : paciente ? "Salvar alterações" : "Cadastrar paciente"}
        </Button>
      </div>
    </form>
  );
}
