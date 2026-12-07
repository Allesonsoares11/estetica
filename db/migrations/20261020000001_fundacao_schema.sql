-- =============================================================================
-- FUNDAÇÃO — esquema completo do MVP (Postgres 17 puro)
-- Convenções:
--   * dinheiro: bigint em CENTAVOS, colunas terminam em _centavos
--   * percentuais: integer em BASIS POINTS (1% = 100; 4,99% = 499), colunas terminam em _bp
--   * datas/horas: timestamptz (exibição em America/Sao_Paulo); datas puras: date
--   * toda tabela de negócio tem clinica_id NOT NULL com índice
--   * FKs entre tabelas de negócio são compostas (id, clinica_id) para impedir
--     referência cruzada entre clínicas
--
-- Papéis do banco:
--   * dono das tabelas (o usuário do DATABASE_URL): migrations, login/sessões, seed e
--     rotinas do sistema. Ignora a RLS (é o dono) — o app só o usa fora do contexto
--     de uma usuária.
--   * app_usuario (NOLOGIN, NOBYPASSRLS): o app troca para ele em CADA requisição
--     (`set local role` + `app.user_id`, ver src/lib/db). Toda a segurança por papel
--     (RLS, travas, views) vale para ele.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Extensões (no schema "extensions", fora do public)
-- ---------------------------------------------------------------------------
create schema if not exists extensions;
create extension if not exists citext with schema extensions;
create extension if not exists unaccent with schema extensions;

-- Operadores do citext (e o pgTAP dos testes) sem precisar qualificar o schema.
do $$
begin
  execute format('alter database %I set search_path = public, extensions', current_database());
end;
$$;
set search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- Papel da aplicação (papéis são do cluster: criados uma vez, sobrevivem ao db:reset)
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_usuario') then
    create role app_usuario nologin nosuperuser nobypassrls noinherit nocreatedb nocreaterole;
  end if;
  -- O dono precisa poder fazer `set role app_usuario` (sem herdar os privilégios dele).
  execute format('grant app_usuario to %I with inherit false, set true', current_user);
end;
$$;

-- Usuária logada na transação atual (substitui o auth.uid() do Supabase).
-- O app grava com set_config('app.user_id', <uuid>, true) — vale só até o fim da transação.
-- Nulo = rotina do sistema (seed, cron) ou ninguém logado.
create schema if not exists app;
create or replace function app.uid()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif(current_setting('app.user_id', true), '')::uuid;
$$;

-- ---------------------------------------------------------------------------
-- Autenticação própria: usuárias, sessões e tentativas de login.
-- Só o dono lê/grava estas tabelas (RLS ligada, sem policies e sem grants para app_usuario).
-- ---------------------------------------------------------------------------
create table public.usuarios (
  id uuid primary key default gen_random_uuid(),
  email extensions.citext not null unique
    check (length(email) between 3 and 254 and position('@' in email) > 1),
  nome text,
  -- "scrypt$N$r$p$<sal base64>$<hash base64>" (src/lib/auth/senha.ts). Nulo = sem senha (não entra).
  senha_hash text,
  criado_em timestamptz not null default now()
);
comment on table public.usuarios is 'Contas de acesso (e-mail + senha). Substitui auth.users.';

create table public.sessoes (
  -- SHA-256 do token aleatório guardado no cookie (o token em si nunca é gravado)
  token_hash bytea primary key check (length(token_hash) = 32),
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  expira_em timestamptz not null,
  criado_em timestamptz not null default now()
);
create index sessoes_usuario_idx on public.sessoes (usuario_id);
create index sessoes_expira_idx on public.sessoes (expira_em);

create table public.tentativas_login (
  id bigint generated always as identity primary key,
  email extensions.citext not null,
  ip text not null,
  criado_em timestamptz not null default now()
);
create index tentativas_login_email_ip_idx on public.tentativas_login (email, ip, criado_em);
create index tentativas_login_ip_idx on public.tentativas_login (ip, criado_em);

alter table public.usuarios enable row level security;
alter table public.sessoes enable row level security;
alter table public.tentativas_login enable row level security;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.papel_membro as enum ('dona', 'recepcao', 'profissional');
create type public.status_atendimento as enum ('agendado', 'confirmado', 'realizado', 'faltou', 'cancelado');
create type public.tipo_recebimento as enum ('sinal', 'parcela', 'quitacao', 'avulso');
create type public.forma_pagamento as enum ('pix', 'dinheiro', 'debito', 'credito', 'boleto', 'outro');
create type public.tipo_custo_atendimento as enum ('insumo', 'comissao', 'taxa', 'outro', 'imposto');
create type public.categoria_despesa as enum ('aluguel', 'salario', 'conta', 'marketing', 'imposto', 'outro');
create type public.tipo_saida_caixa as enum ('compra_insumo', 'pagamento_comissao', 'outro_nao_lucro');
create type public.tipo_lembrete as enum ('retorno', 'confirmacao', 'feedback', 'aniversario', 'inativa');
create type public.status_lembrete as enum ('pendente', 'feito', 'ignorado');

-- ---------------------------------------------------------------------------
-- Funções utilitárias
-- ---------------------------------------------------------------------------
create or replace function public.tg_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.tg_clinica_imutavel()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.clinica_id is distinct from old.clinica_id then
    raise exception 'clinica_id não pode ser alterado' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.formatar_brl(p_centavos bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'R$ ' || replace(replace(replace(to_char(coalesce(p_centavos, 0) / 100.0, 'FM999,999,999,990.00'), ',', '_'), '.', ','), '_', '.');
$$;

-- "Modo sistema": RPCs internas (ex.: anonimização) podem desligar as travas de papel
-- dentro da própria transação. Só o código do servidor executa SQL (não há API pública
-- de banco), e o app nunca grava app.sistema fora dessas RPCs.
create or replace function public.em_modo_sistema()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(current_setting('app.sistema', true), '') = 'on';
$$;

create or replace function public.hoje_sp()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;

create or replace function public.normalizar_texto(p text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(regexp_replace(trim(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p, ''))), '\s+', ' ', 'g'));
$$;

-- ---------------------------------------------------------------------------
-- clinicas
-- ---------------------------------------------------------------------------
create table public.clinicas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) > 0),
  telefone text,
  logo_url text,
  cor_primaria text check (cor_primaria is null or cor_primaria ~ '^#[0-9a-fA-F]{6}$'),
  aliquota_imposto_bp integer not null default 0 check (aliquota_imposto_bp between 0 and 10000),
  horario_funcionamento jsonb
    check (horario_funcionamento is null or jsonb_typeof(horario_funcionamento) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.clinicas.aliquota_imposto_bp is 'Alíquota de imposto sobre receita em basis points (600 = 6%)';
comment on column public.clinicas.horario_funcionamento is
  'Dias e horários de atendimento: [{"dia":0-6 (0=domingo),"abre":"HH:MM","fecha":"HH:MM"}]';

-- ---------------------------------------------------------------------------
-- membros (usuárias da clínica e profissionais; user_id nulo = profissional sem login)
-- ---------------------------------------------------------------------------
create table public.membros (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  user_id uuid references public.usuarios (id) on delete set null,
  nome text not null check (length(trim(nome)) > 0),
  papel public.papel_membro not null,
  cor text check (cor is null or cor ~ '^#[0-9a-fA-F]{6}$'),
  ativo boolean not null default true,
  tem_login boolean generated always as (user_id is not null) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinica_id),
  unique (clinica_id, user_id)
);
create index membros_clinica_id_idx on public.membros (clinica_id);
create index membros_user_id_idx on public.membros (user_id);

-- ---------------------------------------------------------------------------
-- pacientes
-- ---------------------------------------------------------------------------
create table public.pacientes (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  telefone text,
  email text,
  data_nascimento date check (data_nascimento is null or data_nascimento >= '1900-01-01'),
  cpf text,
  observacoes text,
  consentimento_lgpd_em timestamptz,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinica_id)
);
create index pacientes_clinica_id_idx on public.pacientes (clinica_id);
create index pacientes_clinica_nome_idx on public.pacientes (clinica_id, nome);

-- ---------------------------------------------------------------------------
-- procedimentos (preço SEMPRE definido pela clínica)
-- ---------------------------------------------------------------------------
create table public.procedimentos (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  descricao text,
  preco_centavos bigint not null check (preco_centavos >= 0 and preco_centavos <= 1000000000),
  duracao_min integer not null default 60 check (duracao_min between 5 and 720),
  dias_retorno integer check (dias_retorno is null or (dias_retorno > 0 and dias_retorno <= 3650)),
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinica_id)
);
create index procedimentos_clinica_id_idx on public.procedimentos (clinica_id);

-- ---------------------------------------------------------------------------
-- comissoes (valores de comissão — somente dona)
--   membro_id preenchido + procedimento_id nulo  -> comissão padrão do membro
--   procedimento_id preenchido + membro_id nulo  -> comissão do procedimento (sobrescreve a do membro)
--   ambos preenchidos                            -> regra específica membro x procedimento (maior prioridade)
-- ---------------------------------------------------------------------------
create table public.comissoes (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  membro_id uuid,
  procedimento_id uuid,
  comissao_bp integer not null check (comissao_bp between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (membro_id is not null or procedimento_id is not null),
  foreign key (membro_id, clinica_id) references public.membros (id, clinica_id) on delete cascade,
  foreign key (procedimento_id, clinica_id) references public.procedimentos (id, clinica_id) on delete cascade,
  unique nulls not distinct (clinica_id, membro_id, procedimento_id)
);
create index comissoes_clinica_id_idx on public.comissoes (clinica_id);

-- ---------------------------------------------------------------------------
-- insumos e ficha técnica
-- ---------------------------------------------------------------------------
create table public.insumos (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  unidade text not null default 'un',
  custo_unitario_centavos bigint not null default 0
    check (custo_unitario_centavos >= 0 and custo_unitario_centavos <= 1000000000),
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, clinica_id)
);
create index insumos_clinica_id_idx on public.insumos (clinica_id);

create table public.procedimento_insumos (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  procedimento_id uuid not null,
  insumo_id uuid not null,
  quantidade numeric(12, 3) not null check (quantidade > 0),
  created_at timestamptz not null default now(),
  foreign key (procedimento_id, clinica_id) references public.procedimentos (id, clinica_id) on delete cascade,
  foreign key (insumo_id, clinica_id) references public.insumos (id, clinica_id) on delete restrict,
  unique (procedimento_id, insumo_id)
);
create index procedimento_insumos_clinica_id_idx on public.procedimento_insumos (clinica_id);
create index procedimento_insumos_insumo_idx on public.procedimento_insumos (insumo_id);

-- ---------------------------------------------------------------------------
-- atendimentos (NUNCA excluídos — apenas status 'cancelado')
-- ---------------------------------------------------------------------------
create table public.atendimentos (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  paciente_id uuid not null,
  profissional_id uuid not null,
  procedimento_id uuid not null,
  inicio timestamptz not null,
  fim timestamptz not null,
  status public.status_atendimento not null default 'agendado',
  valor_fechado_centavos bigint not null check (valor_fechado_centavos >= 0),
  motivo_cancelamento text,
  observacoes text,
  criado_por uuid references public.usuarios (id) on delete set null default app.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (fim > inicio),
  constraint atendimentos_valor_teto check (valor_fechado_centavos <= 1000000000),
  constraint atendimentos_inicio_faixa check (inicio >= '2000-01-01' and inicio < '2100-01-01'),
  constraint atendimentos_duracao_max check (fim - inicio <= interval '24 hours'),
  unique (id, clinica_id),
  foreign key (paciente_id, clinica_id) references public.pacientes (id, clinica_id),
  foreign key (profissional_id, clinica_id) references public.membros (id, clinica_id),
  foreign key (procedimento_id, clinica_id) references public.procedimentos (id, clinica_id)
);
create index atendimentos_clinica_id_idx on public.atendimentos (clinica_id);
create index atendimentos_clinica_inicio_idx on public.atendimentos (clinica_id, inicio);
create index atendimentos_profissional_inicio_idx on public.atendimentos (profissional_id, inicio);
create index atendimentos_paciente_idx on public.atendimentos (paciente_id);
create index atendimentos_procedimento_idx on public.atendimentos (procedimento_id);
create index atendimentos_paciente_status_inicio_idx on public.atendimentos (paciente_id, status, inicio);

create or replace function public.tg_impedir_exclusao_atendimento()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Atendimentos não podem ser excluídos; use status = cancelado' using errcode = '42501';
end;
$$;

-- ---------------------------------------------------------------------------
-- taxas_forma_pagamento (cadastradas pela clínica)
-- ---------------------------------------------------------------------------
create table public.taxas_forma_pagamento (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  forma public.forma_pagamento not null,
  parcelas smallint not null default 1 check (parcelas between 1 and 24),
  taxa_bp integer not null check (taxa_bp between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinica_id, forma, parcelas)
);
create index taxas_forma_pagamento_clinica_id_idx on public.taxas_forma_pagamento (clinica_id);

-- ---------------------------------------------------------------------------
-- recebimentos (caixa)
-- ---------------------------------------------------------------------------
create table public.recebimentos (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  atendimento_id uuid,
  paciente_id uuid not null,
  tipo public.tipo_recebimento not null,
  forma public.forma_pagamento not null,
  parcelas smallint not null default 1 check (parcelas between 1 and 24),
  valor_centavos bigint not null check (valor_centavos > 0),
  taxa_valor_centavos bigint not null default 0 check (taxa_valor_centavos >= 0),
  recebido_em date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  observacoes text,
  criado_por uuid references public.usuarios (id) on delete set null default app.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recebimentos_valor_teto check (valor_centavos <= 1000000000),
  constraint recebimentos_taxa_ate_valor check (taxa_valor_centavos <= valor_centavos),
  constraint recebimentos_data_faixa check (recebido_em >= '2000-01-01' and recebido_em < '2100-01-01'),
  foreign key (atendimento_id, clinica_id) references public.atendimentos (id, clinica_id),
  foreign key (paciente_id, clinica_id) references public.pacientes (id, clinica_id)
);
create index recebimentos_clinica_id_idx on public.recebimentos (clinica_id);
create index recebimentos_clinica_recebido_idx on public.recebimentos (clinica_id, recebido_em);
create index recebimentos_atendimento_idx on public.recebimentos (atendimento_id);
create index recebimentos_paciente_idx on public.recebimentos (paciente_id);

-- ---------------------------------------------------------------------------
-- custos_atendimento (custos efetivos de cada atendimento — somente dona)
--   Ao virar "realizado" o banco grava insumos (custo unitário do dia), comissão (bp do
--   dia) e imposto (alíquota do dia). Mudanças futuras de preço/comissão/alíquota NÃO
--   alteram atendimentos já realizados.
-- ---------------------------------------------------------------------------
create table public.custos_atendimento (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  atendimento_id uuid not null,
  tipo public.tipo_custo_atendimento not null,
  descricao text,
  valor_centavos bigint not null check (valor_centavos >= 0),
  automatico boolean not null default false,
  percentual_bp integer check (percentual_bp is null or percentual_bp between 0 and 10000),
  insumo_id uuid,
  quantidade numeric(12, 3),
  custo_unitario_centavos bigint check (custo_unitario_centavos is null or custo_unitario_centavos >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint custos_atendimento_valor_teto check (valor_centavos <= 1000000000),
  foreign key (atendimento_id, clinica_id) references public.atendimentos (id, clinica_id)
);
comment on column public.custos_atendimento.automatico is
  'true = gerado pelo banco quando o atendimento virou realizado (insumo/comissão/imposto), com valores congelados';
comment on column public.custos_atendimento.percentual_bp is 'Comissão ou alíquota (bp) usada no cálculo, congelada';
create index custos_atendimento_clinica_id_idx on public.custos_atendimento (clinica_id);
create index custos_atendimento_atendimento_idx on public.custos_atendimento (atendimento_id);

-- ---------------------------------------------------------------------------
-- despesas (custos fixos/variáveis da clínica — somente dona)
-- ---------------------------------------------------------------------------
create table public.despesas (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  categoria public.categoria_despesa not null,
  descricao text not null,
  valor_centavos bigint not null check (valor_centavos >= 0),
  competencia date not null check (extract(day from competencia) = 1),
  vencimento date,
  pago_em date,
  recorrente boolean not null default false,
  origem_id uuid references public.despesas (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint despesas_valor_teto check (valor_centavos <= 1000000000),
  constraint despesas_competencia_faixa check (competencia >= '2000-01-01' and competencia < '2100-01-01'),
  constraint despesas_vencimento_faixa check (vencimento is null or (vencimento >= '2000-01-01' and vencimento < '2100-01-01')),
  constraint despesas_pago_faixa check (pago_em is null or (pago_em >= '2000-01-01' and pago_em < '2100-01-01'))
);
comment on column public.despesas.competencia is 'Mês de competência: sempre o dia 1 do mês (ex.: 2026-10-01)';
comment on column public.despesas.origem_id is 'Despesa recorrente do mês anterior que originou esta cópia';
create index despesas_clinica_id_idx on public.despesas (clinica_id);
create index despesas_clinica_competencia_idx on public.despesas (clinica_id, competencia);
create unique index despesas_recorrente_unica
  on public.despesas (clinica_id, competencia, origem_id) where origem_id is not null;

-- ---------------------------------------------------------------------------
-- saidas_caixa (PLANO A) — compras de insumos e pagamentos de comissão (e outras saídas
-- que não mexem no lucro). Não são despesas: o lucro já desconta, atendimento a
-- atendimento, o insumo usado e a comissão gerada (custos_atendimento). Lançar a compra
-- ou o pagamento como despesa contaria duas vezes. Estas saídas mexem SOMENTE no caixa.
-- ---------------------------------------------------------------------------
create table public.saidas_caixa (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  tipo public.tipo_saida_caixa not null,
  descricao text not null check (length(trim(descricao)) between 1 and 200),
  valor_centavos bigint not null check (valor_centavos > 0 and valor_centavos <= 1000000000),
  data_pagamento date not null check (data_pagamento >= '2000-01-01' and data_pagamento < '2100-01-01'),
  membro_id uuid,
  insumo_id uuid,
  quantidade numeric(12, 3) check (quantidade is null or quantidade > 0),
  observacoes text,
  criado_por uuid references public.usuarios (id) on delete set null default app.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (tipo <> 'pagamento_comissao' or membro_id is not null),
  foreign key (membro_id, clinica_id) references public.membros (id, clinica_id),
  foreign key (insumo_id, clinica_id) references public.insumos (id, clinica_id) on delete set null (insumo_id)
);
comment on table public.saidas_caixa is
  'Compras de insumo e pagamentos de comissão: saem do caixa, mas NÃO do lucro (que já desconta insumos e comissões por atendimento).';
create index saidas_caixa_clinica_id_idx on public.saidas_caixa (clinica_id);
create index saidas_caixa_clinica_data_idx on public.saidas_caixa (clinica_id, data_pagamento);
create index saidas_caixa_membro_idx on public.saidas_caixa (membro_id);

-- ---------------------------------------------------------------------------
-- lembretes
-- ---------------------------------------------------------------------------
create table public.lembretes (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  paciente_id uuid not null,
  atendimento_id uuid,
  tipo public.tipo_lembrete not null,
  data_prevista date not null,
  status public.status_lembrete not null default 'pendente',
  feito_em timestamptz,
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lembretes_data_faixa check (data_prevista >= '2000-01-01' and data_prevista < '2100-01-01'),
  foreign key (paciente_id, clinica_id) references public.pacientes (id, clinica_id),
  foreign key (atendimento_id, clinica_id) references public.atendimentos (id, clinica_id)
);
create index lembretes_clinica_id_idx on public.lembretes (clinica_id);
create index lembretes_clinica_data_idx on public.lembretes (clinica_id, status, data_prevista);
create index lembretes_paciente_idx on public.lembretes (paciente_id);

-- ---------------------------------------------------------------------------
-- modelos_mensagem (um por tipo por clínica). Placeholders: {nome} {procedimento} {data} {hora} {clinica}
-- ---------------------------------------------------------------------------
create table public.modelos_mensagem (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  tipo public.tipo_lembrete not null,
  texto text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinica_id, tipo)
);
create index modelos_mensagem_clinica_id_idx on public.modelos_mensagem (clinica_id);

-- ---------------------------------------------------------------------------
-- auditoria (preenchida por trigger e pelas RPCs de exportação/anonimização)
-- ---------------------------------------------------------------------------
create table public.auditoria (
  id bigint generated always as identity primary key,
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  user_id uuid,
  tabela text not null,
  registro_id uuid,
  acao text not null,
  dados jsonb,
  created_at timestamptz not null default now(),
  constraint auditoria_acao_check check (acao in ('INSERT', 'UPDATE', 'DELETE', 'EXPORTACAO', 'ANONIMIZACAO'))
);
create index auditoria_clinica_id_idx on public.auditoria (clinica_id, created_at desc);
create index auditoria_registro_idx on public.auditoria (tabela, registro_id);

-- ---------------------------------------------------------------------------
-- Triggers: updated_at, clinica_id imutável, atendimento não excluível
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'clinicas', 'membros', 'pacientes', 'procedimentos', 'comissoes', 'insumos',
    'atendimentos', 'taxas_forma_pagamento', 'recebimentos', 'custos_atendimento',
    'despesas', 'saidas_caixa', 'lembretes', 'modelos_mensagem'
  ] loop
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.tg_set_updated_at()', t);
  end loop;

  foreach t in array array[
    'membros', 'pacientes', 'procedimentos', 'comissoes', 'insumos', 'procedimento_insumos',
    'atendimentos', 'taxas_forma_pagamento', 'recebimentos', 'custos_atendimento',
    'despesas', 'saidas_caixa', 'lembretes', 'modelos_mensagem', 'auditoria'
  ] loop
    execute format(
      'create trigger clinica_imutavel before update on public.%I for each row execute function public.tg_clinica_imutavel()', t);
  end loop;
end;
$$;

create trigger impedir_exclusao before delete on public.atendimentos
  for each row execute function public.tg_impedir_exclusao_atendimento();
