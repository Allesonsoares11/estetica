-- Testes do módulo Pacientes: view pacientes_lista respeita RLS e calcula as visitas.
-- Fixtures próprias; tudo é desfeito no rollback.
begin;
create extension if not exists pgtap with schema extensions;
-- funções novas não são executáveis por padrão (db/migrations): libera o pgTAP para app_usuario
grant execute on all functions in schema extensions to app_usuario;

select plan(7);

insert into public.usuarios (id, email) values
  ('00000000-0000-0000-0000-0000000fa001', 'dona.pac@teste.local'),
  ('00000000-0000-0000-0000-0000000fa003', 'prof.pac@teste.local'),
  ('00000000-0000-0000-0000-0000000fb001', 'dona2.pac@teste.local');

insert into public.clinicas (id, nome) values
  ('fa000000-0000-0000-0000-000000000000', 'Clínica PA'),
  ('fb000000-0000-0000-0000-000000000000', 'Clínica PB');

insert into public.membros (id, clinica_id, user_id, nome, papel) values
  ('fa000000-0000-0000-0000-0000000000d1', 'fa000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000fa001', 'Dona', 'dona'),
  ('fa000000-0000-0000-0000-0000000000d3', 'fa000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000fa003', 'Prof', 'profissional'),
  ('fa000000-0000-0000-0000-0000000000d4', 'fa000000-0000-0000-0000-000000000000', null, 'Prof sem login', 'profissional'),
  ('fb000000-0000-0000-0000-0000000000d1', 'fb000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000fb001', 'Dona B', 'dona');

insert into public.pacientes (id, clinica_id, nome) values
  ('fa000000-0000-0000-0000-0000000000e1', 'fa000000-0000-0000-0000-000000000000', 'Paciente PA'),
  ('fb000000-0000-0000-0000-0000000000e1', 'fb000000-0000-0000-0000-000000000000', 'Paciente PB');

insert into public.procedimentos (id, clinica_id, nome, preco_centavos) values
  ('fa000000-0000-0000-0000-0000000000f1', 'fa000000-0000-0000-0000-000000000000', 'Proc', 10000);

-- realizado há 10 dias (prof), realizado há 5 dias (prof sem login), cancelado ontem,
-- agendado daqui 3 dias (prof sem login), confirmado daqui 7 dias (prof)
insert into public.atendimentos (clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, status, valor_fechado_centavos) values
  ('fa000000-0000-0000-0000-000000000000', 'fa000000-0000-0000-0000-0000000000e1', 'fa000000-0000-0000-0000-0000000000d3',
   'fa000000-0000-0000-0000-0000000000f1', '2026-01-10 13:00+00', '2026-01-10 14:00+00', 'realizado', 10000),
  ('fa000000-0000-0000-0000-000000000000', 'fa000000-0000-0000-0000-0000000000e1', 'fa000000-0000-0000-0000-0000000000d4',
   'fa000000-0000-0000-0000-0000000000f1', '2026-01-15 13:00+00', '2026-01-15 14:00+00', 'realizado', 10000),
  ('fa000000-0000-0000-0000-000000000000', 'fa000000-0000-0000-0000-0000000000e1', 'fa000000-0000-0000-0000-0000000000d4',
   'fa000000-0000-0000-0000-0000000000f1', '2026-01-19 13:00+00', '2026-01-19 14:00+00', 'cancelado', 10000),
  ('fa000000-0000-0000-0000-000000000000', 'fa000000-0000-0000-0000-0000000000e1', 'fa000000-0000-0000-0000-0000000000d4',
   'fa000000-0000-0000-0000-0000000000f1', now() + interval '3 days', now() + interval '3 days 1 hour', 'agendado', 10000),
  ('fa000000-0000-0000-0000-000000000000', 'fa000000-0000-0000-0000-0000000000e1', 'fa000000-0000-0000-0000-0000000000d3',
   'fa000000-0000-0000-0000-0000000000f1', now() + interval '7 days', now() + interval '7 days 1 hour', 'confirmado', 10000);

-- Dona ----------------------------------------------------------------------
set local role app_usuario;
select set_config('app.user_id', '00000000-0000-0000-0000-0000000fa001', true);

select results_eq(
  $$ select nome from public.pacientes_lista $$,
  $$ values ('Paciente PA'::text) $$,
  'dona vê só pacientes da própria clínica na view');
select is(
  (select ultima_visita from public.pacientes_lista),
  '2026-01-15 13:00+00'::timestamptz,
  'última visita = atendimento realizado mais recente (ignora cancelado)');
select ok(
  (select proxima_visita between now() + interval '2 days' and now() + interval '4 days' from public.pacientes_lista),
  'próxima visita = agendamento futuro mais próximo');

-- Profissional: RLS de atendimentos limita às datas dos próprios atendimentos ------
select set_config('app.user_id', '00000000-0000-0000-0000-0000000fa003', true);
select is(
  (select ultima_visita from public.pacientes_lista),
  '2026-01-10 13:00+00'::timestamptz,
  'profissional vê só a última visita dela');
select ok(
  (select proxima_visita > now() + interval '6 days' from public.pacientes_lista),
  'profissional vê só a próxima visita dela');

-- Outra clínica -------------------------------------------------------------
select set_config('app.user_id', '00000000-0000-0000-0000-0000000fb001', true);
select results_eq(
  $$ select nome, ultima_visita from public.pacientes_lista $$,
  $$ values ('Paciente PB'::text, null::timestamptz) $$,
  'dona B não vê pacientes nem visitas da clínica PA');

-- sem usuária logada (requisição sem sessão) ---------------------------------
select set_config('app.user_id', '', true);
select is_empty($$ select 1 from public.pacientes_lista $$, 'sem login não lê a view');
reset role;

select * from finish();
rollback;
