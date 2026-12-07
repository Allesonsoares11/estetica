-- Testes de RLS / isolamento entre clínicas e papéis.
-- Fixtures próprias (independentes do seed); tudo é desfeito no rollback.
begin;
create extension if not exists pgtap with schema extensions;
-- funções novas não são executáveis por padrão (db/migrations): libera o pgTAP para app_usuario
grant execute on all functions in schema extensions to app_usuario;

select plan(33);

-- ---------------------------------------------------------------------------
-- Fixtures (como postgres, sem RLS)
-- ---------------------------------------------------------------------------
insert into public.usuarios (id, email) values
  ('00000000-0000-0000-0000-00000000a001', 'dona.a@teste.local'),
  ('00000000-0000-0000-0000-00000000a002', 'recepcao.a@teste.local'),
  ('00000000-0000-0000-0000-00000000a003', 'prof.a@teste.local'),
  ('00000000-0000-0000-0000-00000000a004', 'prof2.a@teste.local'),
  ('00000000-0000-0000-0000-00000000b001', 'dona.b@teste.local'),
  ('00000000-0000-0000-0000-00000000c001', 'nova@teste.local');

insert into public.clinicas (id, nome) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Clínica A'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Clínica B');

insert into public.membros (id, clinica_id, user_id, nome, papel) values
  ('aaaaaaaa-0000-0000-0000-0000000000d1', 'aaaaaaaa-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000a001', 'Dona A', 'dona'),
  ('aaaaaaaa-0000-0000-0000-0000000000d2', 'aaaaaaaa-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000a002', 'Recepção A', 'recepcao'),
  ('aaaaaaaa-0000-0000-0000-0000000000d3', 'aaaaaaaa-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000a003', 'Prof A', 'profissional'),
  ('aaaaaaaa-0000-0000-0000-0000000000d4', 'aaaaaaaa-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000a004', 'Prof2 A', 'profissional'),
  ('bbbbbbbb-0000-0000-0000-0000000000d1', 'bbbbbbbb-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000b001', 'Dona B', 'dona');

insert into public.pacientes (id, clinica_id, nome) values
  ('aaaaaaaa-0000-0000-0000-0000000000e1', 'aaaaaaaa-0000-0000-0000-000000000000', 'Paciente A'),
  ('bbbbbbbb-0000-0000-0000-0000000000e1', 'bbbbbbbb-0000-0000-0000-000000000000', 'Paciente B');

insert into public.procedimentos (id, clinica_id, nome, preco_centavos) values
  ('aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-000000000000', 'Proc A', 10000),
  ('bbbbbbbb-0000-0000-0000-0000000000f1', 'bbbbbbbb-0000-0000-0000-000000000000', 'Proc B', 20000);

insert into public.atendimentos (id, clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, valor_fechado_centavos) values
  ('aaaaaaaa-0000-0000-0000-000000000a01', 'aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-0000000000e1',
   'aaaaaaaa-0000-0000-0000-0000000000d3', 'aaaaaaaa-0000-0000-0000-0000000000f1', now(), now() + interval '1 hour', 10000),
  ('aaaaaaaa-0000-0000-0000-000000000a02', 'aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-0000000000e1',
   'aaaaaaaa-0000-0000-0000-0000000000d4', 'aaaaaaaa-0000-0000-0000-0000000000f1', now(), now() + interval '1 hour', 10000),
  ('bbbbbbbb-0000-0000-0000-000000000a01', 'bbbbbbbb-0000-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-0000000000e1',
   'bbbbbbbb-0000-0000-0000-0000000000d1', 'bbbbbbbb-0000-0000-0000-0000000000f1', now(), now() + interval '1 hour', 20000);

insert into public.taxas_forma_pagamento (clinica_id, forma, parcelas, taxa_bp) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'credito', 1, 500);

insert into public.recebimentos (clinica_id, atendimento_id, paciente_id, tipo, forma, valor_centavos) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000a01', 'aaaaaaaa-0000-0000-0000-0000000000e1', 'quitacao', 'pix', 10000),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-000000000a01', 'bbbbbbbb-0000-0000-0000-0000000000e1', 'quitacao', 'pix', 20000);

insert into public.despesas (clinica_id, categoria, descricao, valor_centavos, competencia) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'aluguel', 'Aluguel A', 100000, '2026-10-01'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'aluguel', 'Aluguel B', 200000, '2026-10-01');

insert into public.custos_atendimento (clinica_id, atendimento_id, tipo, valor_centavos) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000a01', 'insumo', 1000);

insert into public.comissoes (clinica_id, membro_id, comissao_bp) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-0000000000d3', 3000);

-- ===========================================================================
-- Dona da clínica A: isolamento entre clínicas
-- ===========================================================================
set local role app_usuario;
select set_config('app.user_id', '00000000-0000-0000-0000-00000000a001', true);

select results_eq(
  $$ select nome from public.pacientes order by nome $$,
  $$ values ('Paciente A'::text) $$,
  'dona A lê somente pacientes da clínica A');
select is_empty($$ select 1 from public.pacientes where clinica_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$,
  'dona A não lê pacientes da clínica B');
select is_empty($$ select 1 from public.atendimentos where clinica_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$,
  'dona A não lê atendimentos da clínica B');
select is_empty($$ select 1 from public.recebimentos where clinica_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$,
  'dona A não lê recebimentos da clínica B');
select is_empty($$ select 1 from public.despesas where clinica_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$,
  'dona A não lê despesas da clínica B');
select is_empty($$ select 1 from public.clinicas where id = 'bbbbbbbb-0000-0000-0000-000000000000' $$,
  'dona A não lê a clínica B');
select results_eq($$ select count(*)::int from public.despesas $$, array[1], 'dona A lê as próprias despesas');
select results_eq($$ select count(*)::int from public.atendimentos $$, array[2], 'dona A lê todos os atendimentos da clínica A');

select throws_ok(
  $$ insert into public.pacientes (clinica_id, nome) values ('bbbbbbbb-0000-0000-0000-000000000000', 'Intrusa') $$,
  '42501', null, 'dona A não insere paciente na clínica B');
select throws_ok(
  $$ insert into public.despesas (clinica_id, categoria, descricao, valor_centavos, competencia)
     values ('bbbbbbbb-0000-0000-0000-000000000000', 'outro', 'x', 1, '2026-10-01') $$,
  '42501', null, 'dona A não insere despesa na clínica B');
select throws_ok(
  $$ insert into public.atendimentos (clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, valor_fechado_centavos)
     values ('aaaaaaaa-0000-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-0000000000e1', 'aaaaaaaa-0000-0000-0000-0000000000d3',
             'aaaaaaaa-0000-0000-0000-0000000000f1', now(), now() + interval '1 hour', 100) $$,
  '23503', null, 'atendimento da clínica A não pode referenciar paciente da clínica B');

update public.pacientes set nome = 'Hackeada' where id = 'bbbbbbbb-0000-0000-0000-0000000000e1';
delete from public.despesas where clinica_id = 'bbbbbbbb-0000-0000-0000-000000000000';
delete from public.atendimentos where id = 'aaaaaaaa-0000-0000-0000-000000000a01';

select throws_ok(
  $$ update public.pacientes set clinica_id = 'bbbbbbbb-0000-0000-0000-000000000000' where id = 'aaaaaaaa-0000-0000-0000-0000000000e1' $$,
  '42501', null, 'clinica_id de um registro não pode ser trocado');

reset role;
select is((select nome from public.pacientes where id = 'bbbbbbbb-0000-0000-0000-0000000000e1'), 'Paciente B',
  'update da dona A não altera paciente da clínica B');
select is((select count(*)::int from public.despesas where clinica_id = 'bbbbbbbb-0000-0000-0000-000000000000'), 1,
  'delete da dona A não remove despesa da clínica B');
select is((select count(*)::int from public.atendimentos where id = 'aaaaaaaa-0000-0000-0000-000000000a01'), 1,
  'atendimento não é excluído pelo app (sem policy de delete)');
select throws_ok(
  $$ delete from public.atendimentos where id = 'aaaaaaaa-0000-0000-0000-000000000a01' $$,
  '42501', null, 'trigger impede excluir atendimento mesmo sem RLS');

-- ===========================================================================
-- Recepção da clínica A
-- ===========================================================================
set local role app_usuario;
select set_config('app.user_id', '00000000-0000-0000-0000-00000000a002', true);

select is_empty($$ select 1 from public.despesas $$, 'recepção não lê despesas');
select is_empty($$ select 1 from public.custos_atendimento $$, 'recepção não lê custos de atendimento');
select is_empty($$ select 1 from public.taxas_forma_pagamento $$, 'recepção não lê taxas das formas de pagamento');
select is_empty($$ select 1 from public.comissoes $$, 'recepção não lê comissões');
select throws_ok(
  $$ insert into public.despesas (clinica_id, categoria, descricao, valor_centavos, competencia)
     values ('aaaaaaaa-0000-0000-0000-000000000000', 'outro', 'x', 1, '2026-10-01') $$,
  '42501', null, 'recepção não insere despesas');
select results_eq($$ select count(*)::int from public.recebimentos $$, array[1], 'recepção lê recebimentos da própria clínica');

insert into public.recebimentos (clinica_id, paciente_id, tipo, forma, valor_centavos)
values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-0000000000e1', 'avulso', 'credito', 10000);
select results_eq(
  $$ select taxa_valor_centavos from public.recebimentos where forma = 'credito' $$,
  $$ values (500::bigint) $$,
  'taxa do recebimento é calculada pelo banco (5% de R$ 100,00 = 500 centavos)');

-- ===========================================================================
-- Profissional da clínica A
-- ===========================================================================
select set_config('app.user_id', '00000000-0000-0000-0000-00000000a003', true);

select is_empty($$ select 1 from public.recebimentos $$, 'profissional não lê recebimentos');
select is_empty($$ select 1 from public.despesas $$, 'profissional não lê despesas');
select is_empty($$ select 1 from public.comissoes $$, 'profissional não lê comissões');
select results_eq($$ select id from public.agenda_itens $$,
  $$ values ('aaaaaaaa-0000-0000-0000-000000000a01'::uuid) $$,
  'profissional lê apenas atendimentos da própria agenda (view agenda_itens)');
select results_eq($$ select count(*)::int from public.pacientes_basico $$, array[1],
  'profissional lê pacientes da clínica (sem dados de contato)');
select throws_ok(
  $$ insert into public.recebimentos (clinica_id, paciente_id, tipo, forma, valor_centavos)
     values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-0000000000e1', 'avulso', 'pix', 100) $$,
  '42501', null, 'profissional não insere recebimentos');

-- ===========================================================================
-- RPC criar_clinica e acesso sem login
-- ===========================================================================
select set_config('app.user_id', '00000000-0000-0000-0000-00000000c001', true);
select isnt(public.criar_clinica('Clínica Nova', 'Fulana'), null, 'criar_clinica retorna o id da nova clínica');
select results_eq(
  $$ select papel::text, (select count(*)::int from public.modelos_mensagem) from public.membros $$,
  $$ values ('dona'::text, 5) $$,
  'criar_clinica cria a usuária como dona e os modelos de mensagem padrão');

-- sem usuária logada (requisição sem sessão): a RLS não devolve nada
select set_config('app.user_id', '', true);
select is_empty($$ select 1 from public.pacientes $$, 'sem login não lê tabelas');
select throws_ok($$ select 1 from public.usuarios $$, '42501', null, 'app_usuario não acessa usuarios/senhas');
reset role;

select * from finish();
rollback;
