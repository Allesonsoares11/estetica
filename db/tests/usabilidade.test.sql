-- Busca sem acento, "Receber e concluir" e textos padrão das mensagens.
begin;
create extension if not exists pgtap with schema extensions;
-- funções novas não são executáveis por padrão (db/migrations): libera o pgTAP para app_usuario
grant execute on all functions in schema extensions to app_usuario;

select plan(9);

insert into public.usuarios (id, email) values
  ('00000000-0000-0000-0000-0000000ce001', 'recepcao.us@teste.local'),
  ('00000000-0000-0000-0000-0000000ce002', 'prof.us@teste.local');
insert into public.clinicas (id, nome) values ('ce000000-0000-0000-0000-000000000000', 'Clínica Usabilidade');
insert into public.membros (id, clinica_id, user_id, nome, papel) values
  ('ce000000-0000-0000-0000-0000000000d1', 'ce000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000ce001', 'Recepção', 'recepcao'),
  ('ce000000-0000-0000-0000-0000000000d2', 'ce000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000ce002', 'Prof', 'profissional');
insert into public.pacientes (id, clinica_id, nome, telefone) values
  ('ce000000-0000-0000-0000-0000000000e1', 'ce000000-0000-0000-0000-000000000000', 'Sabrina Araújo', '11987650001'),
  ('ce000000-0000-0000-0000-0000000000e2', 'ce000000-0000-0000-0000-000000000000', 'Conceição Lima', '11912340002');
insert into public.procedimentos (id, clinica_id, nome, preco_centavos) values
  ('ce000000-0000-0000-0000-0000000000f1', 'ce000000-0000-0000-0000-000000000000', 'Limpeza de pele', 20000);
insert into public.taxas_forma_pagamento (clinica_id, forma, parcelas, taxa_bp) values
  ('ce000000-0000-0000-0000-000000000000', 'debito', 1, 200);
insert into public.atendimentos (id, clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, status, valor_fechado_centavos) values
  ('ce000000-0000-0000-0000-000000000a01', 'ce000000-0000-0000-0000-000000000000', 'ce000000-0000-0000-0000-0000000000e1',
   'ce000000-0000-0000-0000-0000000000d2', 'ce000000-0000-0000-0000-0000000000f1', now() - interval '1 hour', now(), 'confirmado', 20000),
  ('ce000000-0000-0000-0000-000000000a02', 'ce000000-0000-0000-0000-000000000000', 'ce000000-0000-0000-0000-0000000000e1',
   'ce000000-0000-0000-0000-0000000000d2', 'ce000000-0000-0000-0000-0000000000f1', now() + interval '1 day', now() + interval '1 day 1 hour', 'agendado', 20000);
insert into public.recebimentos (clinica_id, atendimento_id, paciente_id, tipo, forma, valor_centavos) values
  ('ce000000-0000-0000-0000-000000000000', 'ce000000-0000-0000-0000-000000000a01', 'ce000000-0000-0000-0000-0000000000e1', 'sinal', 'pix', 5000);
select public.criar_modelos_padrao('ce000000-0000-0000-0000-000000000000');

set local role app_usuario;
select set_config('app.user_id', '00000000-0000-0000-0000-0000000ce001', true);

select results_eq($$ select nome from public.buscar_pacientes('ce000000-0000-0000-0000-000000000000', 'araujo') $$,
  $$ values ('Sabrina Araújo'::text) $$, 'busca sem acento: "araujo" acha "Araújo"');
select results_eq($$ select nome from public.buscar_pacientes('ce000000-0000-0000-0000-000000000000', 'LIMA conceicao') $$,
  $$ values ('Conceição Lima'::text) $$, 'busca ignora maiúsculas, acentos e ordem das palavras');
select results_eq($$ select nome from public.buscar_pacientes('ce000000-0000-0000-0000-000000000000', '(11) 91234') $$,
  $$ values ('Conceição Lima'::text) $$, 'busca por telefone');

select is(public.receber_e_concluir('ce000000-0000-0000-0000-000000000a01', 'debito'), 15000::bigint,
  'receber e concluir quita só o que falta');
select results_eq(
  $$ select (select status::text from public.atendimentos where id = 'ce000000-0000-0000-0000-000000000a01'),
            (select sum(valor_centavos)::bigint from public.recebimentos where atendimento_id = 'ce000000-0000-0000-0000-000000000a01'),
            (select taxa_valor_centavos from public.recebimentos where atendimento_id = 'ce000000-0000-0000-0000-000000000a01' and tipo = 'quitacao') $$,
  $$ values ('realizado'::text, 20000::bigint, 300::bigint) $$,
  'atendimento realizado, quitado e com a taxa do débito');
select throws_ok($$ select public.receber_e_concluir('ce000000-0000-0000-0000-000000000a02', 'pix') $$,
  'P0001', null, 'não conclui atendimento que ainda não começou (tudo ou nada)');
select is((select count(*)::int from public.recebimentos where atendimento_id = 'ce000000-0000-0000-0000-000000000a02'), 0,
  'nada foi recebido do atendimento que falhou');

select set_config('app.user_id', '00000000-0000-0000-0000-0000000ce002', true);
select is_empty($$ select * from public.buscar_pacientes('ce000000-0000-0000-0000-000000000000', 'araujo') $$,
  'profissional não busca pacientes (telefone)');

reset role;
select ok((select texto like '%da sua sessão de {procedimento}%' from public.modelos_mensagem
            where clinica_id = 'ce000000-0000-0000-0000-000000000000' and tipo = 'retorno'),
  'modelo de retorno com texto neutro ("da sua sessão de")');

select * from finish();
rollback;
