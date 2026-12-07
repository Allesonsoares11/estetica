-- Congelamento histórico de custos, lembretes de confirmação, recorrentes sem duplicar e
-- RPCs transacionais (db/migrations/*_fundacao_rpcs).
begin;
create extension if not exists pgtap with schema extensions;
-- funções novas não são executáveis por padrão (db/migrations): libera o pgTAP para app_usuario
grant execute on all functions in schema extensions to app_usuario;

select plan(26);

insert into public.usuarios (id, email) values
  ('00000000-0000-0000-0000-0000000c8001', 'dona.cg@teste.local'),
  ('00000000-0000-0000-0000-0000000c8002', 'recepcao.cg@teste.local');
insert into public.clinicas (id, nome, aliquota_imposto_bp) values
  ('c9000000-0000-0000-0000-000000000000', 'Clínica Congela', 600),
  ('c9000000-0000-0000-0000-00000000000b', 'Outra', 0);
insert into public.membros (id, clinica_id, user_id, nome, papel) values
  ('c9000000-0000-0000-0000-0000000000d1', 'c9000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000c8001', 'Dona', 'dona'),
  ('c9000000-0000-0000-0000-0000000000d2', 'c9000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000c8002', 'Recepção', 'recepcao'),
  ('c9000000-0000-0000-0000-0000000000d3', 'c9000000-0000-0000-0000-000000000000', null, 'Prof', 'profissional');
insert into public.pacientes (id, clinica_id, nome) values
  ('c9000000-0000-0000-0000-0000000000e1', 'c9000000-0000-0000-0000-000000000000', 'Paciente');
insert into public.procedimentos (id, clinica_id, nome, preco_centavos, dias_retorno) values
  ('c9000000-0000-0000-0000-0000000000f1', 'c9000000-0000-0000-0000-000000000000', 'Proc', 10000, 30);
insert into public.insumos (id, clinica_id, nome, unidade, custo_unitario_centavos) values
  ('c9000000-0000-0000-0000-0000000000a1', 'c9000000-0000-0000-0000-000000000000', 'Ampola', 'un', 1000),
  ('c9000000-0000-0000-0000-0000000000b1', 'c9000000-0000-0000-0000-00000000000b', 'Insumo de outra clínica', 'un', 1);
insert into public.procedimento_insumos (clinica_id, procedimento_id, insumo_id, quantidade) values
  ('c9000000-0000-0000-0000-000000000000', 'c9000000-0000-0000-0000-0000000000f1', 'c9000000-0000-0000-0000-0000000000a1', 2);
insert into public.comissoes (clinica_id, membro_id, comissao_bp) values
  ('c9000000-0000-0000-0000-000000000000', 'c9000000-0000-0000-0000-0000000000d3', 3000);
insert into public.atendimentos (id, clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, status, valor_fechado_centavos) values
  ('c9000000-0000-0000-0000-000000000a01', 'c9000000-0000-0000-0000-000000000000', 'c9000000-0000-0000-0000-0000000000e1', 'c9000000-0000-0000-0000-0000000000d3',
   'c9000000-0000-0000-0000-0000000000f1', now() - interval '3 hours', now() - interval '2 hours', 'confirmado', 10000),
  ('c9000000-0000-0000-0000-000000000a02', 'c9000000-0000-0000-0000-000000000000', 'c9000000-0000-0000-0000-0000000000e1', 'c9000000-0000-0000-0000-0000000000d3',
   'c9000000-0000-0000-0000-0000000000f1', now() + interval '1 day', now() + interval '1 day 1 hour', 'agendado', 10000),
  ('c9000000-0000-0000-0000-000000000a03', 'c9000000-0000-0000-0000-000000000000', 'c9000000-0000-0000-0000-0000000000e1', 'c9000000-0000-0000-0000-0000000000d3',
   'c9000000-0000-0000-0000-0000000000f1', now() + interval '1 day 2 hours', now() + interval '1 day 3 hours', 'agendado', 10000),
  ('c9000000-0000-0000-0000-000000000a04', 'c9000000-0000-0000-0000-000000000000', 'c9000000-0000-0000-0000-0000000000e1', 'c9000000-0000-0000-0000-0000000000d3',
   'c9000000-0000-0000-0000-0000000000f1', now() + interval '1 day 4 hours', now() + interval '1 day 5 hours', 'agendado', 10000);
insert into public.lembretes (clinica_id, paciente_id, atendimento_id, tipo, data_prevista)
select clinica_id, paciente_id, id, 'confirmacao', (inicio at time zone 'America/Sao_Paulo')::date - 1
  from public.atendimentos where id in ('c9000000-0000-0000-0000-000000000a02', 'c9000000-0000-0000-0000-000000000a03', 'c9000000-0000-0000-0000-000000000a04');

set local role app_usuario;
select set_config('app.user_id', '00000000-0000-0000-0000-0000000c8001', true);

-- ===========================================================================
-- 9. Congelamento
-- ===========================================================================
update public.atendimentos set status = 'realizado' where id = 'c9000000-0000-0000-0000-000000000a01';
select results_eq(
  $$ select tipo::text, valor_centavos, automatico from public.custos_atendimento
      where atendimento_id = 'c9000000-0000-0000-0000-000000000a01' order by tipo::text $$,
  $$ values ('comissao'::text, 3000::bigint, true), ('imposto', 600::bigint, true), ('insumo', 2000::bigint, true) $$,
  'realizado grava insumo (2 × 10,00), comissão (30%) e imposto (6%) com os valores do dia');

update public.insumos set custo_unitario_centavos = 5000 where id = 'c9000000-0000-0000-0000-0000000000a1';
update public.comissoes set comissao_bp = 5000 where membro_id = 'c9000000-0000-0000-0000-0000000000d3';
update public.clinicas set aliquota_imposto_bp = 1000 where id = 'c9000000-0000-0000-0000-000000000000';
select results_eq(
  $$ select sum(valor_centavos)::bigint from public.custos_atendimento where atendimento_id = 'c9000000-0000-0000-0000-000000000a01' $$,
  array[5600::bigint],
  'mudar preço do insumo, comissão ou alíquota NÃO altera atendimento já realizado');

update public.atendimentos set valor_fechado_centavos = 20000 where id = 'c9000000-0000-0000-0000-000000000a01';
select results_eq(
  $$ select tipo::text, valor_centavos from public.custos_atendimento
      where atendimento_id = 'c9000000-0000-0000-0000-000000000a01' order by tipo::text $$,
  $$ values ('comissao'::text, 6000::bigint), ('imposto', 1200::bigint), ('insumo', 2000::bigint) $$,
  'dona edita o valor: recalcula só comissão e imposto, com os percentuais congelados (30% e 6%)');

update public.atendimentos set status = 'confirmado' where id = 'c9000000-0000-0000-0000-000000000a01';
select is((select count(*)::int from public.custos_atendimento where atendimento_id = 'c9000000-0000-0000-0000-000000000a01'), 0,
  'desfazer remove os custos automáticos');
select is((select status::text from public.lembretes where atendimento_id = 'c9000000-0000-0000-0000-000000000a01' and tipo = 'retorno'),
  'ignorado', 'desfazer ignora o retorno pendente');

update public.atendimentos set status = 'realizado' where id = 'c9000000-0000-0000-0000-000000000a01';
select results_eq(
  $$ select tipo::text, valor_centavos from public.custos_atendimento
      where atendimento_id = 'c9000000-0000-0000-0000-000000000a01' order by tipo::text $$,
  $$ values ('comissao'::text, 10000::bigint), ('imposto', 2000::bigint), ('insumo', 10000::bigint) $$,
  'refazer recalcula com os valores do novo momento, sem duplicar linhas');
select results_eq(
  $$ select count(*)::int, min(status::text) from public.lembretes
      where atendimento_id = 'c9000000-0000-0000-0000-000000000a01' and tipo = 'retorno' $$,
  $$ values (1, 'pendente'::text) $$,
  'refazer reativa o lembrete de retorno que tinha ficado ignorado (sem criar outro)');

-- recepção não edita valor de realizado (trava do bloco 1)
select set_config('app.user_id', '00000000-0000-0000-0000-0000000c8002', true);
select throws_ok(
  $$ update public.atendimentos set valor_fechado_centavos = 1 where id = 'c9000000-0000-0000-0000-000000000a01' $$,
  '42501', null, 'recepção não edita valor de atendimento realizado');

-- ===========================================================================
-- 10. Confirmações acompanham cancelamento, reagendamento e confirmação
-- ===========================================================================
update public.atendimentos set status = 'cancelado', motivo_cancelamento = 'Paciente desmarcou'
 where id = 'c9000000-0000-0000-0000-000000000a02';
select is((select status::text from public.lembretes where atendimento_id = 'c9000000-0000-0000-0000-000000000a02' and tipo = 'confirmacao'),
  'ignorado', 'cancelar ignora a confirmação pendente');

update public.atendimentos set inicio = inicio + interval '5 days', fim = fim + interval '5 days'
 where id = 'c9000000-0000-0000-0000-000000000a03';
select is((select status::text from public.lembretes where atendimento_id = 'c9000000-0000-0000-0000-000000000a03' and tipo = 'confirmacao'),
  'ignorado', 'reagendar para outro dia ignora a confirmação antiga');
update public.atendimentos set inicio = now() + interval '1 day 2 hours', fim = now() + interval '1 day 3 hours'
 where id = 'c9000000-0000-0000-0000-000000000a03';
select results_eq(
  $$ select status::text from public.lembretes where atendimento_id = 'c9000000-0000-0000-0000-000000000a03' and tipo = 'confirmacao' order by created_at, status $$,
  $$ values ('pendente'::text) $$,
  'voltar para amanhã reativa a confirmação daquele dia (sem duplicar)');

update public.atendimentos set status = 'confirmado' where id = 'c9000000-0000-0000-0000-000000000a04';
select is((select status::text from public.lembretes where atendimento_id = 'c9000000-0000-0000-0000-000000000a04' and tipo = 'confirmacao'),
  'feito', 'paciente confirmou: lembrete de confirmação vira feito');

reset role;
select set_config('app.user_id', '', true);
select is(public._gerar_lembretes_clinica('c9000000-0000-0000-0000-000000000000', public.hoje_sp()), 0,
  'gerar_lembretes não recria confirmação já existente para o mesmo dia');
set local role app_usuario;
select set_config('app.user_id', '00000000-0000-0000-0000-0000000c8002', true);
update public.atendimentos set status = 'faltou' where id = 'c9000000-0000-0000-0000-000000000a04';
select is((select count(*)::int from public.lembretes where atendimento_id = 'c9000000-0000-0000-0000-000000000a04' and status = 'pendente'), 0,
  'falta não deixa confirmação pendente');

-- ===========================================================================
-- 11. Despesas recorrentes
-- ===========================================================================
select set_config('app.user_id', '00000000-0000-0000-0000-0000000c8001', true);
insert into public.despesas (clinica_id, categoria, descricao, valor_centavos, competencia, vencimento, recorrente) values
  ('c9000000-0000-0000-0000-000000000000', 'aluguel', 'Aluguel', 300000, '2026-01-01', '2026-01-31', true),
  ('c9000000-0000-0000-0000-000000000000', 'salario', 'Salário', 200000, '2026-01-01', null, true),
  ('c9000000-0000-0000-0000-000000000000', 'salario', 'Salário', 150000, '2026-01-01', null, true),
  ('c9000000-0000-0000-0000-000000000000', 'conta', 'Energia', 40000, '2026-01-01', null, false),
  ('c9000000-0000-0000-0000-000000000000', 'marketing', 'ANÚNCIOS  instagram', 50000, '2026-01-01', null, true),
  ('c9000000-0000-0000-0000-000000000000', 'marketing', 'Anuncios Instagram', 50000, '2026-02-01', null, false);
select is(public.lancar_despesas_recorrentes('c9000000-0000-0000-0000-000000000000', '2026-02-01'), 3,
  'lança as recorrentes do mês anterior (pula a que já existe, ignorando acento/maiúsculas)');
select is(public.lancar_despesas_recorrentes('c9000000-0000-0000-0000-000000000000', '2026-02-01'), 0,
  'rodar de novo não duplica');
select is((select vencimento from public.despesas where competencia = '2026-02-01' and categoria = 'aluguel'), '2026-02-28'::date,
  'vencimento avança um mês, limitado ao último dia');
select throws_ok(
  $$ insert into public.despesas (clinica_id, categoria, descricao, valor_centavos, competencia, recorrente, origem_id)
     select clinica_id, categoria, descricao, valor_centavos, competencia, true, origem_id
       from public.despesas where competencia = '2026-02-01' and categoria = 'aluguel' $$,
  '23505', null, 'índice único impede a mesma cópia duas vezes (cliques concorrentes)');
select set_config('app.user_id', '00000000-0000-0000-0000-0000000c8002', true);
select throws_ok($$ select public.lancar_despesas_recorrentes('c9000000-0000-0000-0000-000000000000', '2026-03-01') $$,
  '42501', null, 'recepção não lança despesas');

-- ===========================================================================
-- 12. RPCs transacionais
-- ===========================================================================
select throws_ok(
  $$ select public.salvar_procedimento('c9000000-0000-0000-0000-000000000000', null, 'X', null, 100, 30, null, null, '[]') $$,
  '42501', null, 'recepção não salva procedimento');
select set_config('app.user_id', '00000000-0000-0000-0000-0000000c8001', true);
select throws_ok(
  $$ select public.salvar_procedimento('c9000000-0000-0000-0000-000000000000', null, 'Novo', null, 15000, 60, 30, 2500,
       '[{"insumo_id":"c9000000-0000-0000-0000-0000000000b1","quantidade":1}]') $$,
  '23503', null, 'insumo de outra clínica: erro');
select is((select count(*)::int from public.procedimentos where nome = 'Novo'), 0,
  'tudo ou nada: o procedimento não fica salvo pela metade');
select isnt(public.salvar_procedimento('c9000000-0000-0000-0000-000000000000', null, 'Novo', null, 15000, 60, 30, 2500,
       '[{"insumo_id":"c9000000-0000-0000-0000-0000000000a1","quantidade":1.5}]'), null,
  'salva procedimento + ficha + comissão de uma vez');
select results_eq(
  $$ select (select count(*)::int from public.procedimento_insumos pi join public.procedimentos p on p.id = pi.procedimento_id where p.nome = 'Novo'),
            (select comissao_bp from public.comissoes c join public.procedimentos p on p.id = c.procedimento_id where p.nome = 'Novo') $$,
  $$ values (1, 2500) $$,
  'ficha técnica e comissão gravadas junto');
select isnt(public.adicionar_membro('c9000000-0000-0000-0000-000000000000', 'Nova Prof', 'profissional', 3500), null,
  'adicionar_membro cria membro e comissão juntos');
select is((select c.comissao_bp from public.comissoes c join public.membros m on m.id = c.membro_id where m.nome = 'Nova Prof'), 3500,
  'comissão padrão da nova profissional gravada');

select * from finish();
rollback;
