-- =============================================================================
-- SEED de desenvolvimento / demonstração
--   Clínica Demo  (11111111-...): dona demo@estetica.app / Demo@1234
--                                 recepcao@estetica.app / Demo@1234
--                                 profissional@estetica.app / Demo@1234
--   Clínica Teste B (22222222-...): dona.b@estetica.app / Demo@1234
--
-- Clínica Demo realista: 3 profissionais + a dona atendendo, recepção, horário seg–sáb,
-- 10 procedimentos, insumos, taxas de 1x a 12x, ~6 meses de atendimentos (60–80
-- realizados/mês), agenda das próximas 2 semanas, pagamentos pendentes, faltas e
-- cancelamentos ocasionais, despesas fixas (~R$ 9 mil/mês), compras de insumo e
-- comissões pagas (Plano A) e lembretes.
--
-- Preços, custos e taxas abaixo são DADOS DA PRÓPRIA CLÍNICA DEMO (fictícios), não sugestões.
-- Datas são relativas a now() (fuso America/Sao_Paulo): o seed nunca "envelhece".
-- Roda com a conexão do dono, sem usuária na transação (rotina do sistema): ver scripts/semear.mjs.
-- Números pseudoaleatórios com semente fixa (setseed) para o resultado ser estável.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Usuárias (senha Demo@1234; hash scrypt gerado por src/lib/auth/senha.ts, um sal por usuária)
-- ---------------------------------------------------------------------------
insert into public.usuarios (id, email, nome, senha_hash) values
  ('a0000000-0000-0000-0000-000000000001', 'demo@estetica.app', 'Mariana Alves',
   'scrypt$32768$8$3$juYOvZ3HbfAaPHAdFV0V1g==$6VzhrXqP3cBzGObJZn3S4F/1kPb9i03K712U1Rcp0f12ZaNE+MjHBkN2JQqBzq7mb9bEnA3wtjIYD+QGPkl46w=='),
  ('a0000000-0000-0000-0000-000000000002', 'recepcao@estetica.app', 'Juliana Costa',
   'scrypt$32768$8$3$RpYxWOG5j74u6E9QApkTwQ==$7gtVU9SejXAQ+fDtiB9ZQmF8c7K5auDy5s2ftHK0qgfdWMIqAN+2eVZsef9wkyN1j09mkQKR93/b8aqO7jUOjg=='),
  ('a0000000-0000-0000-0000-000000000003', 'profissional@estetica.app', 'Camila Rocha',
   'scrypt$32768$8$3$pdroS+qAMWo5dJtn06Hl3g==$ArumKJ09HfMr2WlNTi4SI2VeICYp02+2YTx1emkWqcyiY74TW7jwW/npTs8POPoboOawOZCQaaHxMrePnLTGLA=='),
  ('a0000000-0000-0000-0000-000000000004', 'dona.b@estetica.app', 'Beatriz Lima',
   'scrypt$32768$8$3$r6vIzSDeFicPGyTBCLtt7g==$S2X+y5FJkWI6DNM2iQPjfZlENYj/G0I7uPXCtKb4WMACSPft7dgBnPGqvOBL6k8GVsa96LD1JjImpb6kUVb2EQ==');

-- ---------------------------------------------------------------------------
-- Clínicas (horário: seg–sex 09:00–19:00, sábado 09:00–14:00) e equipe
-- ---------------------------------------------------------------------------
insert into public.clinicas (id, nome, telefone, cor_primaria, aliquota_imposto_bp, horario_funcionamento) values
  ('11111111-1111-1111-1111-111111111111', 'Clínica Demo', '11987650000', '#B76E79', 600,
   '[{"dia":1,"abre":"09:00","fecha":"19:00"},{"dia":2,"abre":"09:00","fecha":"19:00"},{"dia":3,"abre":"09:00","fecha":"19:00"},
     {"dia":4,"abre":"09:00","fecha":"19:00"},{"dia":5,"abre":"09:00","fecha":"19:00"},{"dia":6,"abre":"09:00","fecha":"14:00"}]'),
  ('22222222-2222-2222-2222-222222222222', 'Clínica Teste B', '21987650000', '#6B5B95', 0, null);

select public.criar_modelos_padrao('11111111-1111-1111-1111-111111111111');
select public.criar_modelos_padrao('22222222-2222-2222-2222-222222222222');

insert into public.membros (id, clinica_id, user_id, nome, papel, cor) values
  ('b0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000001', 'Mariana Alves', 'dona', '#B76E79'),
  ('b0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000002', 'Juliana Costa', 'recepcao', null),
  ('b0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000003', 'Camila Rocha', 'profissional', '#7A8B99'),
  ('b0000000-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111', null, 'Bianca Souza', 'profissional', '#8FA77A'),
  ('b0000000-0000-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111', null, 'Larissa Melo', 'profissional', '#C9A04E'),
  ('b0000000-0000-0000-0000-000000000004', '22222222-2222-2222-2222-222222222222', 'a0000000-0000-0000-0000-000000000004', 'Beatriz Lima', 'dona', '#6B5B95');

-- ---------------------------------------------------------------------------
-- Procedimentos (preços definidos pela Clínica Demo)
-- ---------------------------------------------------------------------------
insert into public.procedimentos (id, clinica_id, nome, preco_centavos, duracao_min, dias_retorno) values
  ('d0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Limpeza de pele', 18000, 60, 30),
  ('d0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Toxina botulínica', 110000, 45, 120),
  ('d0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'Preenchimento labial', 140000, 60, 180),
  ('d0000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'Peeling químico', 28000, 45, 30),
  ('d0000000-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111', 'Microagulhamento', 38000, 60, 30),
  ('d0000000-0000-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111', 'Drenagem linfática', 15000, 60, 7),
  ('d0000000-0000-0000-0000-000000000007', '11111111-1111-1111-1111-111111111111', 'Bioestimulador de colágeno', 190000, 60, 90),
  ('d0000000-0000-0000-0000-000000000008', '11111111-1111-1111-1111-111111111111', 'Depilação a laser (axilas)', 12000, 30, 30),
  ('d0000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'Skinbooster', 95000, 45, 60),
  ('d0000000-0000-0000-0000-000000000010', '11111111-1111-1111-1111-111111111111', 'Massagem modeladora', 16000, 60, 7),
  ('d0000000-0000-0000-0000-000000000101', '22222222-2222-2222-2222-222222222222', 'Massagem relaxante', 20000, 60, null);

-- ---------------------------------------------------------------------------
-- Insumos (custos da Clínica Demo) e ficha técnica
-- ---------------------------------------------------------------------------
insert into public.insumos (id, clinica_id, nome, unidade, custo_unitario_centavos) values
  ('e0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Toxina botulínica', 'UI', 900),
  ('e0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Ácido hialurônico 1 ml', 'seringa', 38000),
  ('e0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'Ácido para peeling', 'ml', 900),
  ('e0000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'Cartucho de microagulhamento', 'un', 3500),
  ('e0000000-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111', 'Bioestimulador (frasco)', 'frasco', 60000),
  ('e0000000-0000-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111', 'Kit descartáveis', 'kit', 600),
  ('e0000000-0000-0000-0000-000000000007', '11111111-1111-1111-1111-111111111111', 'Skinbooster (seringa)', 'seringa', 35000),
  ('e0000000-0000-0000-0000-000000000008', '11111111-1111-1111-1111-111111111111', 'Creme/óleo de massagem', 'ml', 8),
  ('e0000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'Máscara e cosméticos de limpeza', 'kit', 2200),
  ('e0000000-0000-0000-0000-000000000101', '22222222-2222-2222-2222-222222222222', 'Óleo de massagem', 'ml', 10);

insert into public.procedimento_insumos (clinica_id, procedimento_id, insumo_id, quantidade)
select '11111111-1111-1111-1111-111111111111', ('d0000000-0000-0000-0000-0000000000' || p)::uuid, ('e0000000-0000-0000-0000-00000000000' || i)::uuid, q
from (values
  ('01', '6', 1), ('01', '9', 1),
  ('02', '1', 30), ('02', '6', 1),
  ('03', '2', 1), ('03', '6', 1),
  ('04', '3', 5), ('04', '6', 1),
  ('05', '4', 1), ('05', '6', 1),
  ('06', '8', 40), ('06', '6', 1),
  ('07', '5', 1), ('07', '6', 1),
  ('08', '6', 1),
  ('09', '7', 1), ('09', '6', 1),
  ('10', '8', 50), ('10', '6', 1)
) as f(p, i, q);
insert into public.procedimento_insumos (clinica_id, procedimento_id, insumo_id, quantidade) values
  ('22222222-2222-2222-2222-222222222222', 'd0000000-0000-0000-0000-000000000101', 'e0000000-0000-0000-0000-000000000101', 30);

-- ---------------------------------------------------------------------------
-- Comissões (bp): profissionais 30–35%; procedimentos com produto caro 20%; a dona não recebe
-- ---------------------------------------------------------------------------
insert into public.comissoes (clinica_id, membro_id, procedimento_id, comissao_bp) values
  ('11111111-1111-1111-1111-111111111111', 'b0000000-0000-0000-0000-000000000003', null, 3500),
  ('11111111-1111-1111-1111-111111111111', 'b0000000-0000-0000-0000-000000000005', null, 3000),
  ('11111111-1111-1111-1111-111111111111', 'b0000000-0000-0000-0000-000000000006', null, 3000),
  ('11111111-1111-1111-1111-111111111111', 'b0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000002', 2000),
  ('11111111-1111-1111-1111-111111111111', 'b0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000003', 2000),
  ('11111111-1111-1111-1111-111111111111', 'b0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000007', 2000),
  ('11111111-1111-1111-1111-111111111111', 'b0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000009', 2000);

-- ---------------------------------------------------------------------------
-- Taxas da maquininha (bp) — cadastradas pela clínica: débito, pix e crédito 1x a 12x
-- ---------------------------------------------------------------------------
insert into public.taxas_forma_pagamento (clinica_id, forma, parcelas, taxa_bp)
select '11111111-1111-1111-1111-111111111111', 'credito', n, (299 + (n - 1) * 90)::int from generate_series(1, 12) n;
insert into public.taxas_forma_pagamento (clinica_id, forma, parcelas, taxa_bp) values
  ('11111111-1111-1111-1111-111111111111', 'debito', 1, 149),
  ('11111111-1111-1111-1111-111111111111', 'pix', 1, 0),
  ('11111111-1111-1111-1111-111111111111', 'dinheiro', 1, 0),
  ('22222222-2222-2222-2222-222222222222', 'credito', 1, 400);

-- ---------------------------------------------------------------------------
-- Pacientes (120 na Demo, 2 na B). Telefone: somente dígitos com DDD.
-- ---------------------------------------------------------------------------
insert into public.pacientes (id, clinica_id, nome, telefone, email, data_nascimento, observacoes, consentimento_lgpd_em)
select
  format('c0000000-0000-0000-0000-%s', lpad(n::text, 12, '0'))::uuid,
  '11111111-1111-1111-1111-111111111111',
  pn[1 + (n - 1) % array_length(pn, 1)] || ' ' || sn[1 + ((n - 1) * 7) % array_length(sn, 1)],
  '119' || lpad((80000000 + n * 13717)::text, 8, '0'),
  case when n % 4 = 0 then null
       else lower(translate(pn[1 + (n - 1) % array_length(pn, 1)], 'áéíóúãõâêôçÁÉÍÓÚ', 'aeiouaoaeocAEIOU')) || n || '@exemplo.com' end,
  case
    when n % 23 = 0 then ((now() at time zone 'America/Sao_Paulo')::date - make_interval(years => 28 + n % 15))::date
    else make_date(1965 + (n * 7) % 40, ((n * 5) % 12) + 1, ((n * 11) % 27) + 1)
  end,
  case n % 17 when 0 then 'Alérgica a lidocaína.' when 5 then 'Gestante — evitar ácidos e toxina.'
              when 9 then 'Pele sensível; histórico de melasma.' end,
  now() - ((n % 180) || ' days')::interval
from (
  select array['Ana', 'Bruna', 'Carla', 'Daniela', 'Eduarda', 'Fernanda', 'Gabriela', 'Helena', 'Isabela', 'Joana',
               'Karina', 'Larissa', 'Marcela', 'Natália', 'Patrícia', 'Renata', 'Sabrina', 'Tatiane', 'Vanessa', 'Aline',
               'Beatriz', 'Cristina', 'Débora', 'Elaine', 'Flávia', 'Giovana', 'Ingrid', 'Juliana', 'Letícia', 'Mônica',
               'Priscila', 'Rafaela', 'Simone', 'Thaís', 'Viviane', 'Roberto', 'Lucas', 'Camila', 'Paula', 'Yasmin'] as pn,
         array['Souza', 'Ferreira', 'Mendes', 'Ribeiro', 'Martins', 'Oliveira', 'Santos', 'Carvalho', 'Gomes', 'Barbosa',
               'Lopes', 'Pereira', 'Dias', 'Cardoso', 'Moreira', 'Teixeira', 'Araújo', 'Rocha', 'Nunes', 'Almeida',
               'Conceição', 'Freitas', 'Castro', 'Pinto', 'Vieira'] as sn
) s, generate_series(1, 120) n;

insert into public.pacientes (id, clinica_id, nome, telefone) values
  ('c0000000-0000-0000-0000-000000000901', '22222222-2222-2222-2222-222222222222', 'Paciente da Clínica B', '21999990001'),
  ('c0000000-0000-0000-0000-000000000902', '22222222-2222-2222-2222-222222222222', 'Outra Paciente B', '21999990002');

-- ---------------------------------------------------------------------------
-- Atendimentos: 6 meses para trás (realizados, faltas, cancelamentos) + 14 dias à frente
-- Rotina do sistema (sem usuário): os triggers geram custos congelados e retornos.
-- ---------------------------------------------------------------------------
do $$
declare
  v_clinica constant uuid := '11111111-1111-1111-1111-111111111111';
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_inicio_periodo date := (date_trunc('month', now() at time zone 'America/Sao_Paulo') - interval '5 months')::date;
  v_profs uuid[] := array['b0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000005',
                          'b0000000-0000-0000-0000-000000000006', 'b0000000-0000-0000-0000-000000000001']::uuid[];
  -- procedimentos da Camila (injetáveis) e das demais
  v_proc_camila text[] := array['02', '02', '03', '07', '09', '05', '01'];
  v_proc_outras text[] := array['01', '01', '04', '05', '06', '06', '08', '10', '10', '01'];
  v_proc_dona text[] := array['02', '03', '07', '09', '05'];
  v_dia date;
  v_codigo text;
  v_dow int;
  v_fecha int;
  v_qtd int;
  k int;
  v_prof uuid;
  v_proc record;
  v_minuto int[];
  v_idx int;
  v_inicio timestamptz;
  v_status public.status_atendimento;
  v_id uuid;
  v_paciente uuid;
  v_valor bigint;
  v_r double precision;
  v_forma public.forma_pagamento;
  v_parcelas int;
  v_pago bigint;
begin
  perform setseed(0.4242);
  v_dia := v_inicio_periodo;
  while v_dia <= v_hoje + 14 loop
    v_dow := extract(dow from v_dia)::int;
    if v_dow between 1 and 6 then
      v_fecha := case when v_dow = 6 then 14 * 60 else 19 * 60 end;
      -- 3 a 5 atendimentos por dia útil (~70–80 realizados por mês); sábado 1–2
      v_qtd := case when v_dow = 6 then 1 + floor(random() * 2)::int else 3 + floor(random() * 2.1)::int end;
      v_minuto := array[9 * 60, 9 * 60 + 30, 10 * 60, 9 * 60];  -- próximo horário livre de cada profissional
      for k in 1..v_qtd loop
        v_idx := 1 + floor(random() * 4)::int;
        if v_idx = 4 and random() < 0.3 then v_idx := 1 + floor(random() * 3)::int; end if; -- a dona atende menos
        v_prof := v_profs[v_idx];
        -- sorteia o procedimento ANTES da consulta (random() no WHERE seria sorteado por linha)
        v_codigo := case v_idx
                      when 1 then v_proc_camila[1 + floor(random() * array_length(v_proc_camila, 1))::int]
                      when 4 then v_proc_dona[1 + floor(random() * array_length(v_proc_dona, 1))::int]
                      else v_proc_outras[1 + floor(random() * array_length(v_proc_outras, 1))::int]
                    end;
        select * into v_proc from public.procedimentos
         where id = ('d0000000-0000-0000-0000-0000000000' || v_codigo)::uuid;
        if v_minuto[v_idx] + v_proc.duracao_min > v_fecha then continue; end if;
        v_inicio := (v_dia + make_interval(mins => v_minuto[v_idx])) at time zone 'America/Sao_Paulo';
        v_minuto[v_idx] := v_minuto[v_idx] + v_proc.duracao_min + 30 * floor(random() * 4)::int;

        v_r := random();
        if v_inicio + make_interval(mins => v_proc.duracao_min) <= now() then
          v_status := case when v_r < 0.05 then 'faltou' when v_r < 0.10 then 'cancelado' else 'realizado' end;
        elsif v_inicio <= now() then
          continue; -- não cria atendimento "em andamento" agora
        else
          v_status := case when v_r < 0.45 or v_inicio > now() + interval '3 days' then 'agendado' else 'confirmado' end;
        end if;

        v_paciente := format('c0000000-0000-0000-0000-%s', lpad((1 + floor(random() * 120))::int::text, 12, '0'))::uuid;
        -- alguns atendimentos com desconto dado pela própria clínica
        v_valor := case when random() < 0.15 then (v_proc.preco_centavos * 90 / 100) else v_proc.preco_centavos end;
        v_id := gen_random_uuid();
        insert into public.atendimentos (id, clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim,
                                         status, valor_fechado_centavos, motivo_cancelamento)
        values (v_id, v_clinica, v_paciente, v_prof, v_proc.id, v_inicio, v_inicio + make_interval(mins => v_proc.duracao_min),
                v_status, v_valor,
                case when v_status = 'cancelado' then
                  (array['Paciente remarcou por motivo pessoal', 'Imprevisto no trabalho', 'Paciente doente'])[1 + floor(random() * 3)::int]
                end);

        -- forma de pagamento: pix 40%, crédito 35% (parcelado nos caros), débito 15%, dinheiro 10%
        v_r := random();
        v_forma := case when v_r < 0.40 then 'pix' when v_r < 0.75 then 'credito' when v_r < 0.90 then 'debito' else 'dinheiro' end;
        v_parcelas := case when v_forma = 'credito' and v_valor >= 90000 then (array[1, 2, 3, 3, 6, 10])[1 + floor(random() * 6)::int] else 1 end;

        if v_status = 'realizado' then
          v_r := random();
          if v_inicio > now() - interval '45 days' and v_r < 0.07 then
            -- ainda vão pagar: só um sinal de 30% (ou nada)
            if v_r < 0.04 then
              insert into public.recebimentos (clinica_id, atendimento_id, paciente_id, tipo, forma, valor_centavos, recebido_em)
              values (v_clinica, v_id, v_paciente, 'sinal', 'pix', v_valor * 30 / 100, (v_inicio at time zone 'America/Sao_Paulo')::date);
            end if;
          elsif v_valor >= 90000 and random() < 0.5 then
            -- sinal de 30% alguns dias antes + quitação no dia
            v_pago := v_valor * 30 / 100;
            insert into public.recebimentos (clinica_id, atendimento_id, paciente_id, tipo, forma, valor_centavos, recebido_em)
            values (v_clinica, v_id, v_paciente, 'sinal', 'pix', v_pago,
                    greatest((v_inicio at time zone 'America/Sao_Paulo')::date - 3, v_inicio_periodo));
            insert into public.recebimentos (clinica_id, atendimento_id, paciente_id, tipo, forma, parcelas, valor_centavos, recebido_em)
            values (v_clinica, v_id, v_paciente, 'quitacao', v_forma, v_parcelas, v_valor - v_pago, (v_inicio at time zone 'America/Sao_Paulo')::date);
          else
            insert into public.recebimentos (clinica_id, atendimento_id, paciente_id, tipo, forma, parcelas, valor_centavos, recebido_em)
            values (v_clinica, v_id, v_paciente, 'quitacao', v_forma, v_parcelas, v_valor, (v_inicio at time zone 'America/Sao_Paulo')::date);
          end if;
        elsif v_status = 'confirmado' and v_valor >= 90000 then
          -- sinal pago para garantir o horário
          insert into public.recebimentos (clinica_id, atendimento_id, paciente_id, tipo, forma, valor_centavos, recebido_em)
          values (v_clinica, v_id, v_paciente, 'sinal', 'pix', v_valor * 30 / 100, v_hoje);
        end if;
      end loop;
    end if;
    v_dia := v_dia + 1;
  end loop;

  -- Retornos antigos já resolvidos pela recepção (os recentes ficam pendentes)
  update public.lembretes set status = 'feito', feito_em = now() - interval '1 day'
   where clinica_id = v_clinica and tipo = 'retorno' and status = 'pendente'
     and data_prevista < v_hoje - 3 and random() < 0.8;
  update public.lembretes set status = 'ignorado'
   where clinica_id = v_clinica and tipo = 'retorno' and status = 'pendente'
     and data_prevista < v_hoje - 3;
end;
$$;

-- Venda de produto (sem atendimento)
insert into public.recebimentos (clinica_id, paciente_id, tipo, forma, valor_centavos, recebido_em, observacoes)
values ('11111111-1111-1111-1111-111111111111', 'c0000000-0000-0000-0000-000000000005', 'avulso', 'debito', 8900,
        (now() at time zone 'America/Sao_Paulo')::date - 2, 'Protetor solar');

-- ---------------------------------------------------------------------------
-- Despesas fixas (~R$ 9 mil/mês): meses anteriores pagas; mês atual paga até hoje
-- ---------------------------------------------------------------------------
insert into public.despesas (clinica_id, categoria, descricao, valor_centavos, competencia, vencimento, pago_em, recorrente)
select
  '11111111-1111-1111-1111-111111111111', d.categoria::public.categoria_despesa, d.descricao, d.valor,
  m.competencia, m.competencia + (d.dia - 1),
  case when m.competencia = date_trunc('month', now() at time zone 'America/Sao_Paulo')::date
            and d.dia > extract(day from now() at time zone 'America/Sao_Paulo') then null
       else m.competencia + (d.dia - 1) end,
  true
from (values
  ('aluguel', 'Aluguel da sala', 350000, 5),
  ('salario', 'Salário recepção (com encargos)', 260000, 5),
  ('conta', 'Energia elétrica', 52000, 15),
  ('conta', 'Internet e telefone', 18000, 20),
  ('marketing', 'Anúncios Instagram', 90000, 10),
  ('outro', 'Contabilidade', 65000, 25),
  ('outro', 'Sistema e maquininha (aluguel)', 15000, 8),
  ('conta', 'Limpeza e lavanderia', 45000, 28)
) as d(categoria, descricao, valor, dia)
cross join (
  select (date_trunc('month', now() at time zone 'America/Sao_Paulo') - make_interval(months => k))::date as competencia
  from generate_series(0, 5) k
) as m;

-- ---------------------------------------------------------------------------
-- Plano A: compras de insumos (saem do caixa, não do lucro) e comissões pagas
-- (a comissão de cada mês é paga no dia 5 do mês seguinte)
-- ---------------------------------------------------------------------------
insert into public.saidas_caixa (clinica_id, tipo, descricao, valor_centavos, data_pagamento, insumo_id, quantidade)
select '11111111-1111-1111-1111-111111111111', 'compra_insumo', 'Compra: ' || i.nome,
       round(c.qtd * i.custo_unitario_centavos)::bigint, m.mes + c.dia - 1, i.id, c.qtd
from (
  select (date_trunc('month', now() at time zone 'America/Sao_Paulo') - make_interval(months => k))::date as mes
  from generate_series(0, 5) k
) m
cross join (values
  ('e0000000-0000-0000-0000-000000000001'::uuid, 400, 3),   -- 4 frascos de toxina (100 UI)
  ('e0000000-0000-0000-0000-000000000002'::uuid, 5, 6),
  ('e0000000-0000-0000-0000-000000000005'::uuid, 4, 6),
  ('e0000000-0000-0000-0000-000000000006'::uuid, 80, 2),
  ('e0000000-0000-0000-0000-000000000009'::uuid, 15, 12),
  ('e0000000-0000-0000-0000-000000000004'::uuid, 10, 12)
) as c(insumo, qtd, dia)
join public.insumos i on i.id = c.insumo
where m.mes + c.dia - 1 <= (now() at time zone 'America/Sao_Paulo')::date;

insert into public.saidas_caixa (clinica_id, tipo, descricao, valor_centavos, data_pagamento, membro_id)
select '11111111-1111-1111-1111-111111111111', 'pagamento_comissao', 'Comissão — ' || m.nome, sum(c.valor_centavos),
       (date_trunc('month', a.inicio at time zone 'America/Sao_Paulo') + interval '1 month')::date + 4, m.id
  from public.custos_atendimento c
  join public.atendimentos a on a.id = c.atendimento_id
  join public.membros m on m.id = a.profissional_id
 where c.clinica_id = '11111111-1111-1111-1111-111111111111' and c.tipo = 'comissao'
   and (date_trunc('month', a.inicio at time zone 'America/Sao_Paulo') + interval '1 month')::date + 4
       <= (now() at time zone 'America/Sao_Paulo')::date
 group by m.id, m.nome, date_trunc('month', a.inicio at time zone 'America/Sao_Paulo');

-- ---------------------------------------------------------------------------
-- Lembretes do dia (confirmação, feedback, aniversário, inativa) — mesma rotina do app
-- ---------------------------------------------------------------------------
select public._gerar_lembretes_clinica('11111111-1111-1111-1111-111111111111', (now() at time zone 'America/Sao_Paulo')::date - 1);
select public._gerar_lembretes_clinica('11111111-1111-1111-1111-111111111111', (now() at time zone 'America/Sao_Paulo')::date);
update public.lembretes set status = 'feito', feito_em = now()
 where clinica_id = '11111111-1111-1111-1111-111111111111' and status = 'pendente'
   and tipo in ('confirmacao', 'feedback') and data_prevista < (now() at time zone 'America/Sao_Paulo')::date - 1;
-- a recepção já chamou a maioria das pacientes sumidas; ficam 4 para hoje
update public.lembretes set status = 'feito', feito_em = now() - interval '1 day'
 where id in (select id from public.lembretes
               where clinica_id = '11111111-1111-1111-1111-111111111111' and tipo = 'inativa' and status = 'pendente'
               order by id offset 4);

-- ---------------------------------------------------------------------------
-- Clínica Teste B: dados mínimos para testar isolamento
-- ---------------------------------------------------------------------------
insert into public.atendimentos (id, clinica_id, paciente_id, profissional_id, procedimento_id, inicio, fim, status, valor_fechado_centavos)
values ('f0000000-0000-0000-0000-000000000101', '22222222-2222-2222-2222-222222222222',
        'c0000000-0000-0000-0000-000000000901', 'b0000000-0000-0000-0000-000000000004',
        'd0000000-0000-0000-0000-000000000101', now() - interval '2 days', now() - interval '2 days' + interval '1 hour',
        'realizado', 20000);

insert into public.recebimentos (clinica_id, atendimento_id, paciente_id, tipo, forma, valor_centavos, recebido_em)
values ('22222222-2222-2222-2222-222222222222', 'f0000000-0000-0000-0000-000000000101',
        'c0000000-0000-0000-0000-000000000901', 'quitacao', 'credito', 20000, (now() at time zone 'America/Sao_Paulo')::date - 2);

insert into public.despesas (clinica_id, categoria, descricao, valor_centavos, competencia, recorrente)
values ('22222222-2222-2222-2222-222222222222', 'aluguel', 'Aluguel B', 150000,
        date_trunc('month', now() at time zone 'America/Sao_Paulo')::date, true);
