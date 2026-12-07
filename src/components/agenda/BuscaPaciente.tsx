"use client";

import { Search, UserPlus, X } from "lucide-react";
import { useEffect, useId, useState, useTransition } from "react";
import { buscarPacientes, cadastrarPacienteRapido, type PacienteResumo } from "@/app/(app)/agenda/actions";
import { Button, Input } from "@/components/ui";
import { classesCampo } from "@/components/ui";
import type { ResultadoAcao } from "@/lib/acoes";
import { cn } from "@/lib/cn";
import { formatarTelefone } from "@/lib/whatsapp";

/**
 * Escolha da paciente: busca por nome ou telefone; se não achar, "cadastrar rápido"
 * (nome + telefone). Envia `paciente_id` no formulário por um input hidden.
 */
export function BuscaPaciente({
  selecionada,
  aoSelecionar,
  erro,
}: {
  selecionada: PacienteResumo | null;
  aoSelecionar: (p: PacienteResumo | null) => void;
  erro?: string;
}) {
  const id = useId();
  const [termo, setTermo] = useState("");
  const [resultados, setResultados] = useState<PacienteResumo[]>([]);
  const [buscou, setBuscou] = useState("");
  const [buscando, iniciarBusca] = useTransition();
  const [cadastrando, setCadastrando] = useState(false);
  const [rapido, setRapido] = useState({ nome: "", telefone: "" });
  const [estadoRapido, setEstadoRapido] = useState<ResultadoAcao<PacienteResumo> | null>(null);
  const [salvando, iniciarSalvar] = useTransition();

  useEffect(() => {
    const t = termo.trim();
    if (t.length < 2) return;
    const timer = setTimeout(() => {
      iniciarBusca(async () => {
        const r = await buscarPacientes(t);
        setResultados(r);
        setBuscou(t);
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [termo]);

  if (selecionada) {
    return (
      <div className="space-y-1.5">
        <p className="text-sm font-medium text-texto">
          Paciente<span className="ml-0.5 text-perigo">*</span>
        </p>
        <div className="flex min-h-11 items-center justify-between gap-2 rounded-[var(--radius-campo)] border border-primaria/40 bg-primaria-suave px-3 py-2">
          <div className="min-w-0">
            <p className="truncate font-medium text-texto">{selecionada.nome}</p>
            {selecionada.telefone && (
              <p className="text-sm text-texto-suave">{formatarTelefone(selecionada.telefone)}</p>
            )}
          </div>
          <Button variante="fantasma" tamanho="sm" onClick={() => aoSelecionar(null)}>
            Trocar
          </Button>
        </div>
        <input type="hidden" name="paciente_id" value={selecionada.id} />
      </div>
    );
  }

  if (cadastrando) {
    const salvar = () => {
      const fd = new FormData();
      fd.set("nome", rapido.nome);
      fd.set("telefone", rapido.telefone);
      iniciarSalvar(async () => {
        const r = await cadastrarPacienteRapido(null, fd);
        setEstadoRapido(r);
        if (r.ok && r.dados) {
          aoSelecionar(r.dados);
          setCadastrando(false);
        }
      });
    };
    const campos = estadoRapido && !estadoRapido.ok ? estadoRapido.campos : undefined;
    return (
      <div className="space-y-3 rounded-[var(--radius-campo)] border border-borda bg-superficie-2 p-3">
        <div className="flex items-center justify-between">
          <p className="font-medium text-texto">Cadastrar paciente rápido</p>
          <button
            type="button"
            onClick={() => setCadastrando(false)}
            className="rounded-full p-2 text-texto-suave hover:bg-superficie"
            aria-label="Voltar para a busca"
          >
            <X className="size-4" />
          </button>
        </div>
        <Input
          label="Nome"
          required
          value={rapido.nome}
          onChange={(e) => setRapido({ ...rapido, nome: e.target.value })}
          erro={campos?.nome}
          autoComplete="off"
        />
        <Input
          label="Telefone (WhatsApp)"
          required
          type="tel"
          inputMode="tel"
          placeholder="(11) 98765-4321"
          value={rapido.telefone}
          onChange={(e) => setRapido({ ...rapido, telefone: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              salvar();
            }
          }}
          erro={campos?.telefone}
          dica="Os outros dados podem ser completados depois na ficha da paciente."
        />
        {estadoRapido && !estadoRapido.ok && !campos && <p className="text-sm text-perigo">{estadoRapido.erro}</p>}
        <Button bloco onClick={salvar} carregando={salvando}>
          Cadastrar e escolher
        </Button>
      </div>
    );
  }

  const t = termo.trim();
  const mostrarResultados = t.length >= 2 && buscou === t;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-texto">
        Paciente<span className="ml-0.5 text-perigo">*</span>
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-suave"
          aria-hidden
        />
        <input
          id={id}
          type="search"
          autoComplete="off"
          placeholder="Buscar por nome ou telefone"
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          aria-invalid={erro ? true : undefined}
          className={cn(classesCampo, "pl-9")}
        />
      </div>
      {erro && <p className="text-sm text-perigo">{erro}</p>}
      {buscando && t.length >= 2 && !mostrarResultados && <p className="text-sm text-texto-suave">Buscando...</p>}
      {mostrarResultados && (
        <ul className="divide-y divide-borda overflow-hidden rounded-[var(--radius-campo)] border border-borda">
          {resultados.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => aoSelecionar(p)}
                className="flex min-h-12 w-full flex-col justify-center px-3 py-2 text-left hover:bg-superficie-2"
              >
                <span className="font-medium text-texto">{p.nome}</span>
                {p.telefone && <span className="text-sm text-texto-suave">{formatarTelefone(p.telefone)}</span>}
              </button>
            </li>
          ))}
          {!resultados.length && <li className="px-3 py-3 text-sm text-texto-suave">Nenhuma paciente encontrada.</li>}
        </ul>
      )}
      <Button
        variante="secundaria"
        bloco
        onClick={() => {
          const soDigitos = /^[\d\s()+-]+$/.test(t);
          setRapido({ nome: soDigitos ? "" : t, telefone: soDigitos ? t : "" });
          setEstadoRapido(null);
          setCadastrando(true);
        }}
      >
        <UserPlus className="size-4" aria-hidden /> Cadastrar paciente nova
      </Button>
    </div>
  );
}
