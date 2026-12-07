-- Travas por papel (db/migrations/*_fundacao_seguranca e *_regras_e_automacoes): provas de conceito da revisão
-- (P1–P12) viraram testes permanentes. Fixtures próprias, datas relativas a now(); rollback no fim.
begin;
create extension if not exists pgtap with schema extensions;
-- funções novas não são executáveis por padrão (db/migrations): libera o pgTAP para app_usuario
grant execute on all functions in schema extensions to app_usuario;

select plan(60);

-- ---------------------------------------------------------------------------
-- Fixtures (como postgres, sem usuário: rotina do sistema)
-- ---------------------------------------------------------------------------
insert into public.usuarios (id, email) values
  ('00000000-0000-0000-0000-0000000ab001', 'dona.t@teste.local'),
  ('00000000-0000-0000-0000-0000000ab002', 'recepcao.t@teste.local'),
  ('00000000-0000-0000-0000-0000000ab003', 'prof.t@teste.local'),
  ('00000000-0000-0000-0000-0000000ab004', 'prof2.t@teste.local'),
  ('00000000-0000-0000-0000-0000000ab005', 'dona.tb@teste.local');

insert into public.clinicas (id, nome) values
  ('ab000000-0000-0000-0000-000000000000', 'Clínica T'),
  ('ab000000-0000-0000-0000-00000000000b', 'Clínica TB');

insert into public.membros (id, clinica_id, user_id, nome, papel) values
  ('ab000000-0000-0000-0000-0000000000d1', 'ab000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000ab001', 'Dona T', 'dona'),
  ('ab000000-0000-0000-0000-0000000000d2', 'ab000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000ab002', 'Recepção T', 'recepcao'),
  ('ab000000-0000-0000-0000-0000000000d3', 'ab000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000ab003', 'Prof T', 'profissional'),
  ('ab000000-0000-0000-0000-0000000000d4', 'ab000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000ab004', 'Prof2 T', 'profissional'),
  ('ab000000-0000-0000-0000-0000000000b1', 'ab000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000ab005', 'Dona TB', 'dona');

insert into public.pacientes (id, clinica_id, nome, telefone, email, cpf, observacoes) values
  ('ab000000-0000-0000-0000-0000000000e1', 'ab000000-0000-0000-0000-000000000000', 'Maria Sigilosa', '11911112222', 'maria@x.com', '52998224725', 'Alérgica a lidocaína'),
  ('ab000000-0000-0000-0000-0000000000e2', 'ab000000-0000-0000-0000-000000000000', 'Joana', '11933334444', null, null, null);

insert into public.procedimentos (id, clinica_id, nome, preco_centavos, dias_retorno) values
  ('ab000000-0000-0000-0000-0000000000f1', 'ab000000-0000-0000-0000-000000000000', 'Proc T', 10000, 30);

insert into public.taxas_forma_pagamento (clinica_id, forma, parcelas, taxa_bp) values
  ('ab000000-0000-0000-0000-000000000000', 'credito', 1, 300),
  ('ab000000-0000-0000-0000-000000000000', 'credito', 3, 700),
  ('ab000000-0000-0000-0000-000000000000', 'credito', 6, 1000);

-- a1: prof, começou há 2h, confirmado | a2: prof, amanhã | a3: prof2, passado | a4: prof, realizado | a5: prof2, cancelado
insert into public.atendimentos (id, clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, status, valor_fechado_centavos, motivo_cancelamento, observacoes) values
  ('ab000000-0000-0000-0000-000000000a01', 'ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-0000000000e1', 'ab000000-0000-0000-0000-0000000000d3',
   'ab000000-0000-0000-0000-0000000000f1', now() - interval '2 hours', now() - interval '1 hour', 'confirmado', 10000, null, 'obs sigilosa'),
  ('ab000000-0000-0000-0000-000000000a02', 'ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-0000000000e1', 'ab000000-0000-0000-0000-0000000000d3',
   'ab000000-0000-0000-0000-0000000000f1', now() + interval '1 day', now() + interval '1 day 1 hour', 'agendado', 10000, null, null),
  ('ab000000-0000-0000-0000-000000000a03', 'ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-0000000000e2', 'ab000000-0000-0000-0000-0000000000d4',
   'ab000000-0000-0000-0000-0000000000f1', now() - interval '3 hours', now() - interval '2 hours', 'confirmado', 10000, null, null),
  ('ab000000-0000-0000-0000-000000000a04', 'ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-0000000000e2', 'ab000000-0000-0000-0000-0000000000d3',
   'ab000000-0000-0000-0000-0000000000f1', now() - interval '2 days', now() - interval '2 days' + interval '1 hour', 'realizado', 10000, null, null),
  ('ab000000-0000-0000-0000-000000000a05', 'ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-0000000000e2', 'ab000000-0000-0000-0000-0000000000d4',
   'ab000000-0000-0000-0000-0000000000f1', now() - interval '1 day', now() - interval '1 day' + interval '1 hour', 'cancelado', 10000, 'teste', null);

-- ===========================================================================
-- P1/P2: profissional
-- ===========================================================================
set local role app_usuario;
select set_config('app.user_id', '00000000-0000-0000-0000-0000000ab003', true);

update public.atendimentos set valor_fechado_centavos = 9999900, paciente_id = 'ab000000-0000-0000-0000-0000000000e2'
 where id = 'ab000000-0000-0000-0000-000000000a02';
select throws_ok(
  $$ select public.mudar_status_atendimento('ab000000-0000-0000-0000-000000000a02', 'realizado') $$,
  'P0001', null, 'P1: não dá para marcar realizado um atendimento que ainda não começou');
select lives_ok(
  $$ select public.mudar_status_atendimento('ab000000-0000-0000-0000-000000000a01', 'realizado') $$,
  'profissional marca o próprio atendimento (já começado) como realizado');
select throws_ok(
  $$ select public.mudar_status_atendimento('ab000000-0000-0000-0000-000000000a01', 'confirmado') $$,
  '42501', null, 'profissional não desfaz um realizado');
select throws_ok(
  $$ select public.mudar_status_atendimento('ab000000-0000-0000-0000-000000000a03', 'faltou') $$,
  '42501', null, 'profissional não mexe no atendimento de outra profissional');
select throws_ok(
  $$ select public.mudar_status_atendimento('ab000000-0000-0000-0000-000000000a02', 'cancelado', 'x') $$,
  '42501', null, 'profissional não cancela');
select lives_ok(
  $$ select public.mudar_status_atendimento('ab000000-0000-0000-0000-000000000a02', 'confirmado') $$,
  'profissional confirma o próprio atendimento futuro');

select is_empty($$ select 1 from public.pacientes $$, 'P2: profissional não lê a tabela pacientes (CPF/telefone/e-mail)');
select results_eq($$ select nome, observacoes from public.pacientes_basico order by nome $$,
  $$ values ('Joana'::text, null::text), ('Maria Sigilosa'::text, 'Alérgica a lidocaína'::text) $$,
  'profissional lê nome e observações (alergias) pela view pacientes_basico');
select throws_ok($$ select cpf from public.pacientes_basico $$, '42703', null, 'pacientes_basico não tem CPF');
select is((select count(*)::int from public.pacientes_lista where telefone is not null or email is not null), 0,
  'pacientes_lista não mostra telefone/e-mail para a profissional');
select is_empty($$ select 1 from public.atendimentos $$, 'profissional não lê a tabela atendimentos (valores)');
select results_eq(
  $$ select id::text, valor_fechado_centavos from public.agenda_itens order by id $$,
  $$ values ('ab000000-0000-0000-0000-000000000a01', null::bigint), ('ab000000-0000-0000-0000-000000000a02', null::bigint),
            ('ab000000-0000-0000-0000-000000000a04', null::bigint) $$,
  'agenda_itens: só os próprios atendimentos e sem valor');
select is_empty($$ select 1 from public.procedimentos $$, 'profissional não lê preços (tabela procedimentos)');
select results_eq($$ select nome from public.procedimentos_basico $$, $$ values ('Proc T'::text) $$,
  'profissional lê procedimentos sem preço');
select is_empty($$ select 1 from public.lembretes $$, 'profissional não lê lembretes (usam telefone)');
select is_empty($$ select 1 from public.insumos $$, 'profissional não lê custos de insumos');

reset role;
select results_eq(
  $$ select valor_fechado_centavos, paciente_id::text from public.atendimentos where id = 'ab000000-0000-0000-0000-000000000a02' $$,
  $$ values (10000::bigint, 'ab000000-0000-0000-0000-0000000000e1'::text) $$,
  'P1: update direto da profissional (valor/paciente) não altera nada');

-- ===========================================================================
-- P3: recepção não desfaz, não edita cancelado nem valor de realizado
-- ===========================================================================
set local role app_usuario;
select set_config('app.user_id', '00000000-0000-0000-0000-0000000ab002', true);

select throws_ok(
  $$ update public.atendimentos set status = 'confirmado' where id = 'ab000000-0000-0000-0000-000000000a04' $$,
  '42501', null, 'P3: recepção não desfaz um realizado');
select throws_ok(
  $$ update public.atendimentos set status = 'agendado', motivo_cancelamento = null where id = 'ab000000-0000-0000-0000-000000000a05' $$,
  '42501', null, 'recepção não reabre um cancelado');
select throws_ok(
  $$ update public.atendimentos set observacoes = 'x' where id = 'ab000000-0000-0000-0000-000000000a05' $$,
  'P0001', null, 'atendimento cancelado não pode ser editado');
select throws_ok(
  $$ update public.atendimentos set valor_fechado_centavos = 5000 where id = 'ab000000-0000-0000-0000-000000000a04' $$,
  '42501', null, 'recepção não muda valor de atendimento realizado');
select throws_ok(
  $$ update public.atendimentos set status = 'cancelado' where id = 'ab000000-0000-0000-0000-000000000a03' $$,
  'P0001', null, 'cancelar exige motivo');
select throws_ok(
  $$ insert into public.atendimentos (clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, status, valor_fechado_centavos)
     values ('ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-0000000000e1', 'ab000000-0000-0000-0000-0000000000d3',
             'ab000000-0000-0000-0000-0000000000f1', now() - interval '1 day', now() - interval '23 hours', 'realizado', 100) $$,
  'P0001', null, 'atendimento novo não nasce realizado');
select results_eq($$ select count(cpf)::int from public.pacientes $$, array[1], 'recepção lê dados cadastrais (CPF)');
select results_eq($$ select sum(valor_fechado_centavos)::bigint from public.agenda_itens $$, array[50000::bigint],
  'recepção lê valores pela agenda_itens');

-- ===========================================================================
-- P4/P5: recebimentos
-- ===========================================================================
select throws_ok(
  $$ insert into public.recebimentos (clinica_id, atendimento_id, paciente_id, tipo, forma, valor_centavos, taxa_valor_centavos)
     values ('ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-000000000a01', 'ab000000-0000-0000-0000-0000000000e1',
             'quitacao', 'pix', 100, 50) $$,
  '42501', null, 'P4: recepção não informa taxa manual');
select throws_ok(
  $$ insert into public.recebimentos (clinica_id, atendimento_id, paciente_id, tipo, forma, valor_centavos)
     values ('ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-000000000a01', 'ab000000-0000-0000-0000-0000000000e2',
             'quitacao', 'pix', 100) $$,
  'P0001', null, 'P4: paciente do pagamento precisa ser a do atendimento');
select throws_ok(
  $$ insert into public.recebimentos (clinica_id, atendimento_id, paciente_id, tipo, forma, valor_centavos)
     values ('ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-000000000a01', 'ab000000-0000-0000-0000-0000000000e1',
             'quitacao', 'pix', 10001) $$,
  'P0001', 'Valor maior que o que falta receber deste atendimento (falta R$ 100,00).',
  'recebimento acima do que falta é bloqueado');

insert into public.recebimentos (id, clinica_id, atendimento_id, paciente_id, tipo, forma, parcelas, valor_centavos)
values ('ab000000-0000-0000-0000-0000000000c1', 'ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-000000000a01',
        'ab000000-0000-0000-0000-0000000000e1', 'parcela', 'credito', 3, 5000);
select results_eq($$ select taxa_valor_centavos from public.recebimentos where id = 'ab000000-0000-0000-0000-0000000000c1' $$,
  array[350::bigint], 'taxa do crédito 3x calculada no insert (7%)');
update public.recebimentos set valor_centavos = 4000 where id = 'ab000000-0000-0000-0000-0000000000c1';
select results_eq($$ select taxa_valor_centavos from public.recebimentos where id = 'ab000000-0000-0000-0000-0000000000c1' $$,
  array[280::bigint], 'P4: taxa é recalculada no UPDATE do valor');
insert into public.recebimentos (id, clinica_id, atendimento_id, paciente_id, tipo, forma, parcelas, valor_centavos)
values ('ab000000-0000-0000-0000-0000000000c2', 'ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-000000000a01',
        'ab000000-0000-0000-0000-0000000000e1', 'parcela', 'credito', 5, 1000);
select results_eq($$ select taxa_valor_centavos from public.recebimentos where id = 'ab000000-0000-0000-0000-0000000000c2' $$,
  array[100::bigint], 'P5: crédito 5x sem taxa própria usa a menor faixa cadastrada acima (6x = 10%)');
select throws_ok(
  $$ insert into public.recebimentos (clinica_id, atendimento_id, paciente_id, tipo, forma, parcelas, valor_centavos)
     values ('ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-000000000a01', 'ab000000-0000-0000-0000-0000000000e1',
             'parcela', 'credito', 12, 1000) $$,
  'P0001', null, 'P5: crédito 12x sem faixa cadastrada é bloqueado (não usa mais a taxa de 1x)');
select is((public.prever_taxa('ab000000-0000-0000-0000-000000000000', 'credito', 5, 1000) ->> 'taxa_centavos')::int, 100,
  'prever_taxa mostra a taxa antes de salvar (recepção)');
select is((public.prever_taxa('ab000000-0000-0000-0000-000000000000', 'credito', 12, 1000) ->> 'ok')::boolean, false,
  'prever_taxa avisa quando falta cadastrar a taxa');
select throws_ok(
  $$ select public.estornar_recebimento('ab000000-0000-0000-0000-0000000000c2', 'engano') $$,
  '42501', null, 'recepção não estorna pagamento');
select throws_ok(
  $$ select public.gerar_lembretes('ab000000-0000-0000-0000-000000000000', public.hoje_sp() + 5) $$,
  '22023', null, 'P9: gerar_lembretes só para hoje ± 1 dia');

-- ===========================================================================
-- Dona: desfazer, reabrir, estornar, taxa manual, auditoria
-- ===========================================================================
select set_config('app.user_id', '00000000-0000-0000-0000-0000000ab001', true);

select lives_ok($$ update public.atendimentos set status = 'confirmado' where id = 'ab000000-0000-0000-0000-000000000a04' $$,
  'dona desfaz um realizado');
select lives_ok($$ update public.atendimentos set status = 'agendado', motivo_cancelamento = null where id = 'ab000000-0000-0000-0000-000000000a05' $$,
  'dona reabre um cancelado');
select throws_ok(
  $$ update public.atendimentos set valor_fechado_centavos = 1000 where id = 'ab000000-0000-0000-0000-000000000a01' $$,
  'P0001', null, 'valor fechado não fica menor que o já recebido');
select throws_ok(
  $$ insert into public.recebimentos (clinica_id, atendimento_id, paciente_id, tipo, forma, valor_centavos, taxa_valor_centavos)
     values ('ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-000000000a01', 'ab000000-0000-0000-0000-0000000000e1',
             'parcela', 'pix', 100, 200) $$,
  '23514', null, 'taxa nunca maior que o valor (CHECK)');
select throws_ok($$ select public.estornar_recebimento('ab000000-0000-0000-0000-0000000000c2', '  ') $$,
  'P0001', null, 'estorno exige motivo');
select lives_ok($$ select public.estornar_recebimento('ab000000-0000-0000-0000-0000000000c2', 'Lançado em dobro') $$,
  'dona estorna pagamento com motivo');
delete from public.recebimentos where id = 'ab000000-0000-0000-0000-0000000000c1';
select results_eq($$ select count(*)::int from public.recebimentos $$, array[1],
  'estorno remove só o pagamento escolhido; DELETE direto não tem efeito (só pela RPC)');
select results_eq(
  $$ select dados ->> 'motivo' from public.auditoria where tabela = 'recebimentos' and acao = 'DELETE' $$,
  $$ values ('Lançado em dobro'::text) $$,
  'estorno fica na auditoria com o motivo');

select throws_ok($$ select user_id from public.membros $$, '42501', null, 'user_id dos membros não é exposto');
select results_eq($$ select count(*)::int from public.membros where tem_login $$, array[4], 'tem_login substitui o user_id');
select lives_ok($$ select public.registrar_exportacao('ab000000-0000-0000-0000-000000000000', 'pacientes.csv') $$,
  'dona registra a exportação');
select results_eq($$ select acao, dados ->> 'arquivo' from public.auditoria where acao = 'EXPORTACAO' $$,
  $$ values ('EXPORTACAO'::text, 'pacientes.csv'::text) $$, 'exportação fica na auditoria');

-- ===========================================================================
-- P7: dona de outra clínica
-- ===========================================================================
select set_config('app.user_id', '00000000-0000-0000-0000-0000000ab005', true);
select throws_ok(
  $$ insert into public.membros (clinica_id, user_id, nome, papel)
     values ('ab000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000ab003', 'Convidada sem consentimento', 'dona') $$,
  '42501', null, 'P7d: dona não vincula usuária arbitrária (user_id) como membro');
select throws_ok(
  $$ insert into public.membros (clinica_id, nome, papel) values ('ab000000-0000-0000-0000-000000000000', 'Intrusa', 'dona') $$,
  '42501', null, 'P7: dona B não cria membro na clínica T');
select is_empty($$ select 1 from public.agenda_itens where clinica_id = 'ab000000-0000-0000-0000-000000000000' $$,
  'dona B não lê a agenda da clínica T');
select throws_ok($$ select public.anonimizar_paciente('ab000000-0000-0000-0000-0000000000e1') $$,
  '42501', null, 'dona B não anonimiza paciente da clínica T');

-- ===========================================================================
-- P11: faixas de valores e datas
-- ===========================================================================
reset role;
select set_config('app.user_id', '', true);
select throws_ok(
  $$ insert into public.atendimentos (clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, valor_fechado_centavos)
     values ('ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-0000000000e1', 'ab000000-0000-0000-0000-0000000000d3',
             'ab000000-0000-0000-0000-0000000000f1', '0001-01-01', '9999-12-31', 1) $$,
  '23514', null, 'P11: atendimento no ano 1 é recusado');
select throws_ok(
  $$ insert into public.atendimentos (clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, valor_fechado_centavos)
     values ('ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-0000000000e1', 'ab000000-0000-0000-0000-0000000000d3',
             'ab000000-0000-0000-0000-0000000000f1', now() + interval '3 years', now() + interval '3 years 1 hour', 1) $$,
  'P0001', null, 'atendimento a mais de 2 anos é recusado');
select throws_ok(
  $$ insert into public.atendimentos (clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, valor_fechado_centavos)
     values ('ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-0000000000e1', 'ab000000-0000-0000-0000-0000000000d3',
             'ab000000-0000-0000-0000-0000000000f1', now(), now() + interval '1 hour', 2000000000) $$,
  '23514', null, 'valor acima de R$ 10 milhões é recusado');
select throws_ok(
  $$ insert into public.recebimentos (clinica_id, paciente_id, tipo, forma, valor_centavos, recebido_em)
     values ('ab000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-0000000000e1', 'avulso', 'pix', 1, '1900-01-01') $$,
  '23514', null, 'P11: recebimento em 1900 é recusado');

-- ===========================================================================
-- 8. Anonimização (LGPD) — dona da clínica T
-- ===========================================================================
set local role app_usuario;
select set_config('app.user_id', '00000000-0000-0000-0000-0000000ab001', true);
update public.pacientes set observacoes = 'Alérgica a lidocaína e dipirona' where id = 'ab000000-0000-0000-0000-0000000000e1';
select lives_ok($$ select public.anonimizar_paciente('ab000000-0000-0000-0000-0000000000e1') $$, 'dona anonimiza a paciente');
select results_eq(
  $$ select nome, cpf, telefone, email, observacoes from public.pacientes where id = 'ab000000-0000-0000-0000-0000000000e1' $$,
  $$ values ('Paciente removida (LGPD)'::text, null::text, null::text, null::text, null::text) $$,
  'cadastro anonimizado');
select results_eq(
  $$ select count(*)::int, sum(valor_fechado_centavos)::bigint from public.atendimentos where paciente_id = 'ab000000-0000-0000-0000-0000000000e1' $$,
  $$ values (2, 20000::bigint) $$,
  'números financeiros mantidos');
select is(
  (select count(*)::int from public.auditoria
    where dados::text like '%52998224725%' or dados::text like '%Maria Sigilosa%' or dados::text like '%lidocaína%'
       or dados::text like '%obs sigilosa%'),
  0, 'auditoria também não guarda mais os dados pessoais');

select * from finish();
rollback;
