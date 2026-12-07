-- Testes do módulo Lembretes: gerar_lembretes (idempotência, regras por tipo,
-- permissões e isolamento entre clínicas). Fixtures próprias; tudo desfeito no rollback.
begin;
create extension if not exists pgtap with schema extensions;
-- funções novas não são executáveis por padrão (db/migrations): libera o pgTAP para app_usuario
grant execute on all functions in schema extensions to app_usuario;

select plan(24);

-- ---------------------------------------------------------------------------
-- Fixtures (como postgres, sem RLS). Data de referência: 2026-10-20.
-- ---------------------------------------------------------------------------
insert into public.usuarios (id, email) values
  ('00000000-0000-0000-0000-0000000dd001', 'dona.lemb@teste.local'),
  ('00000000-0000-0000-0000-0000000dd002', 'recepcao.lemb@teste.local'),
  ('00000000-0000-0000-0000-0000000dd003', 'prof.lemb@teste.local'),
  ('00000000-0000-0000-0000-0000000ee001', 'dona.outra@teste.local');

insert into public.clinicas (id, nome) values
  ('dddddddd-0000-0000-0000-000000000000', 'Clínica Lembretes'),
  ('eeeeeeee-0000-0000-0000-000000000000', 'Clínica Outra');

insert into public.membros (id, clinica_id, user_id, nome, papel) values
  ('dddddddd-0000-0000-0000-0000000000d1', 'dddddddd-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000dd001', 'Dona', 'dona'),
  ('dddddddd-0000-0000-0000-0000000000d2', 'dddddddd-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000dd002', 'Recepção', 'recepcao'),
  ('dddddddd-0000-0000-0000-0000000000d3', 'dddddddd-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000dd003', 'Prof', 'profissional'),
  ('eeeeeeee-0000-0000-0000-0000000000d1', 'eeeeeeee-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000ee001', 'Dona Outra', 'dona');

insert into public.pacientes (id, clinica_id, nome, data_nascimento, ativo) values
  ('dddddddd-0000-0000-0000-0000000000e1', 'dddddddd-0000-0000-0000-000000000000', 'Ana (agendada amanhã)', null, true),
  ('dddddddd-0000-0000-0000-0000000000e2', 'dddddddd-0000-0000-0000-000000000000', 'Bia (confirmada amanhã, aniversário)', '1990-10-20', true),
  ('dddddddd-0000-0000-0000-0000000000e3', 'dddddddd-0000-0000-0000-000000000000', 'Carla (feedback)', null, true),
  ('dddddddd-0000-0000-0000-0000000000e4', 'dddddddd-0000-0000-0000-000000000000', 'Duda (inativa)', null, true),
  ('dddddddd-0000-0000-0000-0000000000e5', 'dddddddd-0000-0000-0000-000000000000', 'Eva (sumida mas agendada)', null, true),
  ('dddddddd-0000-0000-0000-0000000000e6', 'dddddddd-0000-0000-0000-000000000000', 'Fabi (cadastro inativo)', '1985-10-20', false),
  ('dddddddd-0000-0000-0000-0000000000e7', 'dddddddd-0000-0000-0000-000000000000', 'Gabi (já lembrada)', null, true),
  ('dddddddd-0000-0000-0000-0000000000e8', 'dddddddd-0000-0000-0000-000000000000', 'Helô (29/02)', '2000-02-29', true),
  ('eeeeeeee-0000-0000-0000-0000000000e1', 'eeeeeeee-0000-0000-0000-000000000000', 'Paciente Outra', '1990-10-20', true);

insert into public.procedimentos (id, clinica_id, nome, preco_centavos) values
  ('dddddddd-0000-0000-0000-0000000000f1', 'dddddddd-0000-0000-0000-000000000000', 'Limpeza', 10000),
  ('eeeeeeee-0000-0000-0000-0000000000f1', 'eeeeeeee-0000-0000-0000-000000000000', 'Limpeza Outra', 10000);

insert into public.atendimentos (clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, status, valor_fechado_centavos)
select 'dddddddd-0000-0000-0000-000000000000', ('dddddddd-0000-0000-0000-0000000000' || v.p)::uuid,
       'dddddddd-0000-0000-0000-0000000000d3', 'dddddddd-0000-0000-0000-0000000000f1',
       v.inicio::timestamptz, v.inicio::timestamptz + interval '1 hour', v.status::public.status_atendimento, 10000
from (values
  ('e1', '2026-10-21 13:00:00+00', 'agendado'),
  ('e2', '2026-10-21 15:00:00+00', 'confirmado'),
  ('e3', '2026-10-17 13:00:00+00', 'realizado'),
  ('e4', '2026-08-01 13:00:00+00', 'realizado'),
  ('e5', '2026-08-01 13:00:00+00', 'realizado'),
  ('e5', '2026-11-05 13:00:00+00', 'agendado'),
  ('e6', '2026-07-01 13:00:00+00', 'realizado'),
  ('e7', '2026-07-01 13:00:00+00', 'realizado')
) as v(p, inicio, status);

insert into public.atendimentos (clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, status, valor_fechado_centavos) values
  ('eeeeeeee-0000-0000-0000-000000000000', 'eeeeeeee-0000-0000-0000-0000000000e1', 'eeeeeeee-0000-0000-0000-0000000000d1',
   'eeeeeeee-0000-0000-0000-0000000000f1', '2026-10-17 13:00:00+00', '2026-10-17 14:00:00+00', 'realizado', 10000);

-- Gabi já recebeu (e ignorou) um lembrete de inativa há 40 dias
insert into public.lembretes (clinica_id, paciente_id, tipo, data_prevista, status) values
  ('dddddddd-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-0000000000e7', 'inativa', '2026-09-10', 'ignorado');

-- ===========================================================================
-- Dona da clínica: geração e idempotência
-- ===========================================================================
-- Datas fixas: usa a rotina interna (como postgres). A RPC pública só aceita hoje ± 1 dia.
select is(public._gerar_lembretes_clinica('dddddddd-0000-0000-0000-000000000000', '2026-10-20'), 4,
  'primeira geração cria 4 lembretes (confirmação, feedback, aniversário, inativa)');
select is(public._gerar_lembretes_clinica('dddddddd-0000-0000-0000-000000000000', '2026-10-20'), 0,
  'segunda chamada no mesmo dia não duplica (idempotente)');

select results_eq(
  $$ select p.nome, l.data_prevista from public.lembretes l join public.pacientes p on p.id = l.paciente_id
      where l.clinica_id = 'dddddddd-0000-0000-0000-000000000000' and l.tipo = 'confirmacao' $$,
  $$ values ('Ana (agendada amanhã)'::text, '2026-10-20'::date) $$,
  'confirmação só para atendimento AGENDADO de amanhã, prevista para a véspera');
select results_eq(
  $$ select p.nome, l.data_prevista from public.lembretes l join public.pacientes p on p.id = l.paciente_id
      where l.clinica_id = 'dddddddd-0000-0000-0000-000000000000' and l.tipo = 'feedback' $$,
  $$ values ('Carla (feedback)'::text, '2026-10-20'::date) $$,
  'feedback para atendimento realizado há 3 dias');
select results_eq(
  $$ select p.nome from public.lembretes l join public.pacientes p on p.id = l.paciente_id where l.clinica_id = 'dddddddd-0000-0000-0000-000000000000' and l.tipo = 'aniversario' $$,
  $$ values ('Bia (confirmada amanhã, aniversário)'::text) $$,
  'aniversário só para paciente ativa que faz aniversário no dia');
select results_eq(
  $$ select p.nome from public.lembretes l join public.pacientes p on p.id = l.paciente_id
      where l.clinica_id = 'dddddddd-0000-0000-0000-000000000000' and l.tipo = 'inativa' and l.status = 'pendente' $$,
  $$ values ('Duda (inativa)'::text) $$,
  'inativa: sem atendimento há 60+ dias, sem futuro agendado, sem lembrete recente; cadastro inativo fica de fora');
select is(
  (select l.atendimento_id from public.lembretes l
    where l.tipo = 'inativa' and l.paciente_id = 'dddddddd-0000-0000-0000-0000000000e4'),
  (select a.id from public.atendimentos a where a.paciente_id = 'dddddddd-0000-0000-0000-0000000000e4'),
  'lembrete de inativa aponta para o último atendimento realizado');
select is(
  (select count(*)::int from public.lembretes where tipo = 'inativa' and paciente_id = 'dddddddd-0000-0000-0000-0000000000e7'), 1,
  'inativa não se repete antes de 60 dias do último lembrete (mesmo ignorado)');

-- lembrete marcado como feito não volta
update public.lembretes set status = 'feito', feito_em = now() where tipo = 'confirmacao';
select is(public._gerar_lembretes_clinica('dddddddd-0000-0000-0000-000000000000', '2026-10-20'), 0,
  'lembrete marcado como feito não é recriado');

-- 61 dias depois a paciente inativa pode ser lembrada de novo
select ok(public._gerar_lembretes_clinica('dddddddd-0000-0000-0000-000000000000', '2026-12-20') >= 1,
  'nova geração 61 dias depois cria lembretes');
select is(
  (select count(*)::int from public.lembretes where tipo = 'inativa' and paciente_id = 'dddddddd-0000-0000-0000-0000000000e4'), 2,
  'inativa pode ser lembrada de novo depois de 60 dias');

-- feedback com repescagem (realizado há 5 dias, ninguém abriu o sistema)
-- (fixture "no futuro" como realizado: modo sistema só para montar o cenário)
select set_config('app.sistema', 'on', true);
insert into public.atendimentos (clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, status, valor_fechado_centavos) values
  ('dddddddd-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-0000000000e1', 'dddddddd-0000-0000-0000-0000000000d3',
   'dddddddd-0000-0000-0000-0000000000f1', '2026-12-15 13:00:00+00', '2026-12-15 14:00:00+00', 'realizado', 10000);
select set_config('app.sistema', '', true);
select is(public._gerar_lembretes_clinica('dddddddd-0000-0000-0000-000000000000', '2026-12-20'), 1,
  'feedback atrasado (até 7 dias) ainda é gerado, uma única vez');
select is(
  (select data_prevista from public.lembretes where tipo = 'feedback' and paciente_id = 'dddddddd-0000-0000-0000-0000000000e1'),
  '2026-12-18'::date, 'feedback atrasado mantém a data prevista original (aparece como atrasado)');

-- ===========================================================================
-- Isolamento entre clínicas
-- ===========================================================================
select is_empty(
  $$ select 1 from public.lembretes where clinica_id = 'eeeeeeee-0000-0000-0000-000000000000' $$,
  'gerar para a clínica A não cria nada na clínica B');

select is(public._gerar_lembretes_clinica('eeeeeeee-0000-0000-0000-000000000000', '2026-10-20'), 2,
  'clínica B gera os próprios lembretes (feedback + aniversário)');

set local role app_usuario;
select set_config('app.user_id', '00000000-0000-0000-0000-0000000ee001', true);
select throws_ok(
  $$ select public.gerar_lembretes('dddddddd-0000-0000-0000-000000000000') $$,
  '42501', null, 'dona de outra clínica não gera lembretes da clínica A');
select is_empty(
  $$ select 1 from public.lembretes where clinica_id = 'dddddddd-0000-0000-0000-000000000000' $$,
  'dona B não enxerga lembretes da clínica A');

-- ===========================================================================
-- Papéis
-- ===========================================================================
select set_config('app.user_id', '00000000-0000-0000-0000-0000000dd002', true);
select lives_ok($$ select public.gerar_lembretes('dddddddd-0000-0000-0000-000000000000') $$,
  'recepção pode gerar os lembretes de hoje');

select set_config('app.user_id', '00000000-0000-0000-0000-0000000dd003', true);
select throws_ok(
  $$ select public.gerar_lembretes('dddddddd-0000-0000-0000-000000000000') $$,
  '42501', null, 'profissional não gera lembretes');
select throws_ok(
  $$ select public._gerar_lembretes_clinica('dddddddd-0000-0000-0000-000000000000', '2026-10-20') $$,
  '42501', null, 'função interna não é executável pelo app (app_usuario)');
select throws_ok(
  $$ select public.gerar_lembretes_todas_clinicas('2026-10-20') $$,
  '42501', null, 'geração de todas as clínicas não é executável pelo app (app_usuario)');

-- sem usuária logada (requisição sem sessão)
select set_config('app.user_id', '', true);
select throws_ok(
  $$ select public.gerar_lembretes('dddddddd-0000-0000-0000-000000000000') $$,
  '42501', null, 'sem login não executa gerar_lembretes');
reset role;

-- ===========================================================================
-- Rotina de todas as clínicas (cron, conexão do dono) e aniversário em 29/02
-- ===========================================================================
select ok(public.gerar_lembretes_todas_clinicas('2027-02-28') >= 1, 'gerar_lembretes_todas_clinicas roda com a conexão do dono');
select is(
  (select data_prevista from public.lembretes where tipo = 'aniversario' and paciente_id = 'dddddddd-0000-0000-0000-0000000000e8'),
  '2027-02-28'::date, 'nascida em 29/02 é lembrada em 28/02 em ano não bissexto');

select * from finish();
rollback;
