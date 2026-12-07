-- Plano A: saídas de caixa (compras de insumo, pagamento de comissão) — só a dona, auditadas.
begin;
create extension if not exists pgtap with schema extensions;
-- funções novas não são executáveis por padrão (db/migrations): libera o pgTAP para app_usuario
grant execute on all functions in schema extensions to app_usuario;

select plan(9);

insert into public.usuarios (id, email) values
  ('00000000-0000-0000-0000-0000000c5001', 'dona.sc@teste.local'),
  ('00000000-0000-0000-0000-0000000c5002', 'recepcao.sc@teste.local'),
  ('00000000-0000-0000-0000-0000000c5003', 'dona.sc.b@teste.local');
insert into public.clinicas (id, nome) values
  ('c5000000-0000-0000-0000-000000000000', 'Clínica Saídas'),
  ('c5000000-0000-0000-0000-00000000000b', 'Clínica Saídas B');
insert into public.membros (id, clinica_id, user_id, nome, papel) values
  ('c5000000-0000-0000-0000-0000000000d1', 'c5000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000c5001', 'Dona', 'dona'),
  ('c5000000-0000-0000-0000-0000000000d2', 'c5000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000c5002', 'Recepção', 'recepcao'),
  ('c5000000-0000-0000-0000-0000000000d3', 'c5000000-0000-0000-0000-000000000000', null, 'Prof', 'profissional'),
  ('c5000000-0000-0000-0000-0000000000b1', 'c5000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000c5003', 'Dona B', 'dona');

set local role app_usuario;
select set_config('app.user_id', '00000000-0000-0000-0000-0000000c5001', true);
select lives_ok(
  $$ insert into public.saidas_caixa (clinica_id, tipo, descricao, valor_centavos, data_pagamento)
     values ('c5000000-0000-0000-0000-000000000000', 'compra_insumo', 'Caixa de luvas', 8000, public.hoje_sp()) $$,
  'dona lança compra de insumo');
select lives_ok(
  $$ insert into public.saidas_caixa (clinica_id, tipo, descricao, valor_centavos, data_pagamento, membro_id)
     values ('c5000000-0000-0000-0000-000000000000', 'pagamento_comissao', 'Comissão — Prof', 30000, public.hoje_sp(),
             'c5000000-0000-0000-0000-0000000000d3') $$,
  'dona registra pagamento de comissão');
select throws_ok(
  $$ insert into public.saidas_caixa (clinica_id, tipo, descricao, valor_centavos, data_pagamento)
     values ('c5000000-0000-0000-0000-000000000000', 'pagamento_comissao', 'Sem profissional', 100, public.hoje_sp()) $$,
  '23514', null, 'pagamento de comissão exige a profissional');
select throws_ok(
  $$ insert into public.saidas_caixa (clinica_id, tipo, descricao, valor_centavos, data_pagamento)
     values ('c5000000-0000-0000-0000-000000000000', 'compra_insumo', 'Futuro', 100, public.hoje_sp() + 10) $$,
  'P0001', null, 'data de pagamento não pode ser no futuro');
select ok((select count(*) = 2 from public.auditoria where tabela = 'saidas_caixa' and acao = 'INSERT'),
  'saídas de caixa ficam na auditoria');

select set_config('app.user_id', '00000000-0000-0000-0000-0000000c5002', true);
select is_empty($$ select 1 from public.saidas_caixa $$, 'recepção não lê compras/comissões pagas');
select throws_ok(
  $$ insert into public.saidas_caixa (clinica_id, tipo, descricao, valor_centavos, data_pagamento)
     values ('c5000000-0000-0000-0000-000000000000', 'compra_insumo', 'x', 100, public.hoje_sp()) $$,
  '42501', null, 'recepção não lança compras');

select set_config('app.user_id', '00000000-0000-0000-0000-0000000c5003', true);
select is_empty($$ select 1 from public.saidas_caixa $$, 'dona de outra clínica não lê');
select throws_ok(
  $$ insert into public.saidas_caixa (clinica_id, tipo, descricao, valor_centavos, data_pagamento)
     values ('c5000000-0000-0000-0000-000000000000', 'compra_insumo', 'x', 100, public.hoje_sp()) $$,
  '42501', null, 'dona de outra clínica não lança');

select * from finish();
rollback;
