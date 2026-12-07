-- Testes das automações do atendimento (custos automáticos, retorno, taxa, exclusão).
begin;
create extension if not exists pgtap with schema extensions;
-- funções novas não são executáveis por padrão (db/migrations): libera o pgTAP para app_usuario
grant execute on all functions in schema extensions to app_usuario;

select plan(9);

insert into public.usuarios (id, email) values
  ('00000000-0000-0000-0000-0000000aa001', 'dona.auto@teste.local'),
  ('00000000-0000-0000-0000-0000000aa002', 'recepcao.auto@teste.local');
insert into public.clinicas (id, nome) values ('cccccccc-0000-0000-0000-000000000000', 'Clínica Auto');
insert into public.membros (id, clinica_id, user_id, nome, papel) values
  ('cccccccc-0000-0000-0000-0000000000d1', 'cccccccc-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000aa001', 'Dona', 'dona'),
  ('cccccccc-0000-0000-0000-0000000000d2', 'cccccccc-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000aa002', 'Recepção', 'recepcao'),
  ('cccccccc-0000-0000-0000-0000000000d3', 'cccccccc-0000-0000-0000-000000000000', null, 'Profissional sem login', 'profissional');
insert into public.pacientes (id, clinica_id, nome) values
  ('cccccccc-0000-0000-0000-0000000000e1', 'cccccccc-0000-0000-0000-000000000000', 'Paciente');
insert into public.procedimentos (id, clinica_id, nome, preco_centavos, dias_retorno) values
  ('cccccccc-0000-0000-0000-0000000000f1', 'cccccccc-0000-0000-0000-000000000000', 'Proc', 50000, 30);
insert into public.insumos (id, clinica_id, nome, unidade, custo_unitario_centavos) values
  ('cccccccc-0000-0000-0000-0000000000a1', 'cccccccc-0000-0000-0000-000000000000', 'Ampola', 'un', 1250);
insert into public.procedimento_insumos (clinica_id, procedimento_id, insumo_id, quantidade) values
  ('cccccccc-0000-0000-0000-000000000000', 'cccccccc-0000-0000-0000-0000000000f1', 'cccccccc-0000-0000-0000-0000000000a1', 2);
insert into public.comissoes (clinica_id, membro_id, procedimento_id, comissao_bp) values
  ('cccccccc-0000-0000-0000-000000000000', 'cccccccc-0000-0000-0000-0000000000d3', null, 3000),
  ('cccccccc-0000-0000-0000-000000000000', null, 'cccccccc-0000-0000-0000-0000000000f1', 2000);
insert into public.atendimentos (id, clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, valor_fechado_centavos) values
  ('cccccccc-0000-0000-0000-000000000a01', 'cccccccc-0000-0000-0000-000000000000', 'cccccccc-0000-0000-0000-0000000000e1',
   'cccccccc-0000-0000-0000-0000000000d3', 'cccccccc-0000-0000-0000-0000000000f1',
   '2026-10-20 13:00:00+00', '2026-10-20 14:00:00+00', 40000);

select is(public.comissao_efetiva_bp('cccccccc-0000-0000-0000-0000000000d3', 'cccccccc-0000-0000-0000-0000000000f1'), 2000,
  'comissão do procedimento sobrescreve a padrão do membro');
select is((select count(*)::int from public.custos_atendimento where atendimento_id = 'cccccccc-0000-0000-0000-000000000a01'), 0,
  'atendimento agendado não gera custos');

-- recepção marca como realizado (ela não tem acesso a custos_atendimento, mas o trigger gera)
set local role app_usuario;
select set_config('app.user_id', '00000000-0000-0000-0000-0000000aa002', true);
update public.atendimentos set status = 'realizado' where id = 'cccccccc-0000-0000-0000-000000000a01';
reset role;

select results_eq(
  $$ select tipo::text, valor_centavos from public.custos_atendimento
     where atendimento_id = 'cccccccc-0000-0000-0000-000000000a01' order by tipo::text desc $$,
  $$ values ('insumo'::text, 2500::bigint), ('comissao'::text, 8000::bigint) $$,
  'realizado gera custo de insumo (2 x 12,50) e comissão (20% de 400,00)');
select results_eq(
  $$ select data_prevista, status::text from public.lembretes where atendimento_id = 'cccccccc-0000-0000-0000-000000000a01' $$,
  $$ values ('2026-11-19'::date, 'pendente'::text) $$,
  'realizado gera lembrete de retorno em data + dias_retorno');

select set_config('app.user_id', '00000000-0000-0000-0000-0000000aa001', true);
update public.atendimentos set valor_fechado_centavos = 50000 where id = 'cccccccc-0000-0000-0000-000000000a01';
select is((select valor_centavos from public.custos_atendimento
            where atendimento_id = 'cccccccc-0000-0000-0000-000000000a01' and tipo = 'comissao'), 10000::bigint,
  'alterar o valor fechado recalcula a comissão');
select is((select count(*)::int from public.lembretes where atendimento_id = 'cccccccc-0000-0000-0000-000000000a01'), 1,
  'não duplica o lembrete de retorno');

update public.atendimentos set status = 'confirmado' where id = 'cccccccc-0000-0000-0000-000000000a01';
select is((select count(*)::int from public.custos_atendimento where atendimento_id = 'cccccccc-0000-0000-0000-000000000a01'), 0,
  'sair de realizado remove custos automáticos');
select is((select status::text from public.lembretes where atendimento_id = 'cccccccc-0000-0000-0000-000000000a01'), 'ignorado',
  'sair de realizado ignora o retorno pendente');

select ok((select count(*) > 0 from public.auditoria
            where tabela = 'atendimentos' and registro_id = 'cccccccc-0000-0000-0000-000000000a01' and acao = 'UPDATE'),
  'alterações de atendimento ficam na auditoria');

select * from finish();
rollback;
