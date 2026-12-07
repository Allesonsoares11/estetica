-- =============================================================================
-- FUNDAÇÃO — travas por papel (triggers BEFORE), automações do atendimento e auditoria
--
-- As travas valem para qualquer caminho (server action, RPC, seed). Funções de trigger
-- não são executáveis por app_usuario (não precisam: o Postgres não checa EXECUTE ao
-- disparar um trigger).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Datas relativas a hoje (não dá para usar now() em CHECK)
-- ---------------------------------------------------------------------------
create or replace function public.tg_validar_datas()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.em_modo_sistema() then
    return new;
  end if;
  if tg_table_name = 'pacientes' then
    if new.data_nascimento is not null and new.data_nascimento > public.hoje_sp()
       and (tg_op = 'INSERT' or new.data_nascimento is distinct from old.data_nascimento) then
      raise exception 'A data de nascimento não pode ser no futuro.';
    end if;
  elsif tg_table_name = 'despesas' then
    if new.competencia > public.hoje_sp() + interval '2 years'
       and (tg_op = 'INSERT' or new.competencia is distinct from old.competencia) then
      raise exception 'O mês da despesa pode ser no máximo daqui a 2 anos.';
    end if;
    if new.pago_em is not null and new.pago_em > public.hoje_sp() + 1
       and (tg_op = 'INSERT' or new.pago_em is distinct from old.pago_em) then
      raise exception 'A data de pagamento não pode ser no futuro.';
    end if;
  elsif tg_table_name = 'saidas_caixa' then
    if new.data_pagamento > public.hoje_sp() + 1
       and (tg_op = 'INSERT' or new.data_pagamento is distinct from old.data_pagamento) then
      raise exception 'A data de pagamento não pode ser no futuro.';
    end if;
  end if;
  return new;
end;
$$;

create trigger validar_datas before insert or update on public.pacientes
  for each row execute function public.tg_validar_datas();
create trigger validar_datas before insert or update on public.despesas
  for each row execute function public.tg_validar_datas();
create trigger validar_datas before insert or update on public.saidas_caixa
  for each row execute function public.tg_validar_datas();

-- ---------------------------------------------------------------------------
-- Atendimentos: regras de status e edição por papel (trigger BEFORE)
-- ---------------------------------------------------------------------------
create or replace function public.tg_atendimento_regras()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_papel public.papel_membro;
  v_mudou_status boolean := tg_op = 'UPDATE' and new.status is distinct from old.status;
  v_mudou_dados boolean;
  v_desfazer boolean;
  v_recebido bigint;
begin
  if public.em_modo_sistema() then
    return new;
  end if;

  -- Regras que valem para todos (inclusive rotinas do sistema e seed) ---------
  if (tg_op = 'INSERT' or new.inicio is distinct from old.inicio)
     and new.inicio > now() + interval '2 years' then
    raise exception 'O atendimento pode ser marcado no máximo 2 anos à frente.';
  end if;
  if new.status = 'realizado' and (tg_op = 'INSERT' or old.status is distinct from 'realizado')
     and new.inicio > now() then
    raise exception 'Só dá para marcar como realizado depois que o horário do atendimento começar.';
  end if;

  if app.uid() is null then
    return new; -- rotina do sistema (seed, cron)
  end if;

  v_papel := public.papel_na_clinica(new.clinica_id);
  if v_papel is null then
    raise exception 'Você não tem permissão para esta ação.' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if v_papel = 'profissional' then
      raise exception 'Só a recepção ou a dona agendam atendimentos.' using errcode = '42501';
    end if;
    if new.status not in ('agendado', 'confirmado') then
      raise exception 'Um atendimento novo começa como agendado ou confirmado.';
    end if;
    return new;
  end if;

  -- UPDATE ----------------------------------------------------------------------
  v_mudou_dados := (new.paciente_id, new.procedimento_id, new.profissional_id, new.inicio, new.fim,
                    new.valor_fechado_centavos, new.observacoes, new.criado_por)
                   is distinct from
                   (old.paciente_id, old.procedimento_id, old.profissional_id, old.inicio, old.fim,
                    old.valor_fechado_centavos, old.observacoes, old.criado_por);

  -- Profissional: só a situação dos próprios atendimentos
  if v_papel = 'profissional' then
    if old.profissional_id is distinct from public.membro_atual_id(old.clinica_id) then
      raise exception 'Você só pode alterar os seus atendimentos.' using errcode = '42501';
    end if;
    if v_mudou_dados or new.motivo_cancelamento is distinct from old.motivo_cancelamento then
      raise exception 'A profissional só pode mudar a situação do atendimento (confirmado, realizado, faltou).'
        using errcode = '42501';
    end if;
  end if;

  -- Cancelado: congelado (só a dona reabre)
  if old.status = 'cancelado' then
    if not v_mudou_status then
      if v_mudou_dados then
        raise exception 'Atendimento cancelado não pode ser editado. A dona pode reabri-lo antes.';
      end if;
    elsif v_mudou_dados then
      raise exception 'Reabra o atendimento antes de editar os dados.';
    end if;
  end if;

  if v_mudou_status then
    v_desfazer := (old.status in ('realizado', 'faltou') and new.status = 'confirmado')
                  or (old.status = 'cancelado' and new.status = 'agendado');
    if v_desfazer then
      if v_papel <> 'dona' then
        raise exception 'Só a dona pode desfazer ou reabrir um atendimento.' using errcode = '42501';
      end if;
    elsif not (
      (old.status = 'agendado' and new.status in ('confirmado', 'realizado', 'faltou', 'cancelado'))
      or (old.status = 'confirmado' and new.status in ('realizado', 'faltou', 'cancelado'))
    ) then
      raise exception 'Não é possível mudar de "%" para "%".', old.status, new.status;
    end if;
    if new.status = 'cancelado' then
      if v_papel = 'profissional' then
        raise exception 'Só a recepção ou a dona cancelam atendimentos.' using errcode = '42501';
      end if;
      if coalesce(trim(new.motivo_cancelamento), '') = '' then
        raise exception 'Conte o motivo do cancelamento.';
      end if;
    end if;
  end if;

  -- Realizado/faltou: dados congelados (a dona desfaz para corrigir)
  if old.status in ('realizado', 'faltou') and new.status = old.status then
    if (new.paciente_id, new.procedimento_id, new.profissional_id, new.inicio, new.fim)
       is distinct from (old.paciente_id, old.procedimento_id, old.profissional_id, old.inicio, old.fim) then
      raise exception 'Este atendimento já foi concluído. Para mudar paciente, procedimento, profissional ou horário, a dona precisa desfazer primeiro.';
    end if;
    if new.valor_fechado_centavos is distinct from old.valor_fechado_centavos and v_papel <> 'dona' then
      raise exception 'Só a dona pode mudar o valor de um atendimento já realizado.' using errcode = '42501';
    end if;
  end if;

  if new.paciente_id is distinct from old.paciente_id and v_papel <> 'dona' then
    raise exception 'Só a dona pode trocar a paciente de um atendimento.' using errcode = '42501';
  end if;

  if new.valor_fechado_centavos < old.valor_fechado_centavos then
    select coalesce(sum(r.valor_centavos), 0) into v_recebido
      from public.recebimentos r where r.atendimento_id = new.id;
    if new.valor_fechado_centavos < v_recebido then
      raise exception 'Já foram recebidos % deste atendimento: o valor não pode ficar menor que isso.',
        public.formatar_brl(v_recebido);
    end if;
  end if;

  return new;
end;
$$;

create trigger regras_papel before insert or update on public.atendimentos
  for each row execute function public.tg_atendimento_regras();

-- ---------------------------------------------------------------------------
-- Comissão efetiva (bp) para membro x procedimento. Só retorna dados para a dona
-- (SECURITY INVOKER: RLS de comissoes se aplica). Prioridade:
--   regra membro+procedimento > regra do procedimento > padrão do membro > 0
-- ---------------------------------------------------------------------------
create or replace function public.comissao_efetiva_bp(p_membro_id uuid, p_procedimento_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select c.comissao_bp from public.comissoes c where c.membro_id = p_membro_id and c.procedimento_id = p_procedimento_id),
    (select c.comissao_bp from public.comissoes c where c.membro_id is null and c.procedimento_id = p_procedimento_id),
    (select c.comissao_bp from public.comissoes c where c.membro_id = p_membro_id and c.procedimento_id is null),
    0
  );
$$;
grant execute on function public.comissao_efetiva_bp(uuid, uuid) to app_usuario;

-- ---------------------------------------------------------------------------
-- Automações do atendimento (SECURITY DEFINER: recepção/profissional marcam "realizado",
-- mas só a dona escreve em custos_atendimento)
--
--   vira realizado: grava e CONGELA insumos (custo do dia), comissão (bp do dia) e imposto
--     (alíquota do dia); cria o lembrete de retorno (ou reativa o que ficou ignorado)
--   dona edita o valor de um realizado: recalcula só comissão e imposto (% congelado)
--   desfaz (sai de realizado): remove as linhas automáticas e ignora o retorno pendente
--   confirmações acompanham o atendimento (cancelar/faltar/realizar ignora; confirmar
--     marca feita; reagendar para outro dia ignora a antiga e cria/reativa a do novo dia)
-- ---------------------------------------------------------------------------
create or replace function public.tg_atendimento_automacoes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_era_realizado boolean := tg_op = 'UPDATE' and old.status = 'realizado';
  v_bp integer;
  v_aliquota integer;
  v_dias integer;
  v_data_retorno date;
  v_dia date;
begin
  if new.status = 'realizado' and not v_era_realizado then
    -- Congela os custos com os valores DESTE momento (refazer depois de desfazer recalcula, sem duplicar)
    delete from public.custos_atendimento where atendimento_id = new.id and automatico;

    insert into public.custos_atendimento
      (clinica_id, atendimento_id, tipo, descricao, valor_centavos, automatico, insumo_id, quantidade, custo_unitario_centavos)
    select new.clinica_id, new.id, 'insumo',
           i.nome || ' (' || replace(trim(trailing '.' from trim(trailing '0' from pi.quantidade::text)), '.', ',') || ' ' || i.unidade || ')',
           round(pi.quantidade * i.custo_unitario_centavos)::bigint, true, i.id, pi.quantidade, i.custo_unitario_centavos
      from public.procedimento_insumos pi
      join public.insumos i on i.id = pi.insumo_id
     where pi.procedimento_id = new.procedimento_id;

    v_bp := public.comissao_efetiva_bp(new.profissional_id, new.procedimento_id);
    if v_bp > 0 then
      insert into public.custos_atendimento (clinica_id, atendimento_id, tipo, descricao, valor_centavos, automatico, percentual_bp)
      values (new.clinica_id, new.id, 'comissao',
              'Comissão ' || replace(trim(trailing '.' from trim(trailing '0' from (v_bp / 100.0)::text)), '.', ',') || '%',
              round(new.valor_fechado_centavos * v_bp / 10000.0)::bigint, true, v_bp);
    end if;

    select c.aliquota_imposto_bp into v_aliquota from public.clinicas c where c.id = new.clinica_id;
    if coalesce(v_aliquota, 0) > 0 then
      insert into public.custos_atendimento (clinica_id, atendimento_id, tipo, descricao, valor_centavos, automatico, percentual_bp)
      values (new.clinica_id, new.id, 'imposto',
              'Imposto ' || replace(trim(trailing '.' from trim(trailing '0' from (v_aliquota / 100.0)::text)), '.', ',') || '%',
              round(new.valor_fechado_centavos * v_aliquota / 10000.0)::bigint, true, v_aliquota);
    end if;

    -- Lembrete de retorno: cria, ou reativa o que ficou ignorado ao desfazer
    select p.dias_retorno into v_dias from public.procedimentos p where p.id = new.procedimento_id;
    if v_dias is not null then
      v_data_retorno := (new.inicio at time zone 'America/Sao_Paulo')::date + v_dias;
      if not exists (
        select 1 from public.lembretes l
         where l.atendimento_id = new.id and l.tipo = 'retorno' and l.status in ('pendente', 'feito')
      ) then
        update public.lembretes
           set status = 'pendente', data_prevista = v_data_retorno, feito_em = null
         where id = (select l.id from public.lembretes l
                      where l.atendimento_id = new.id and l.tipo = 'retorno' and l.status = 'ignorado'
                      order by l.created_at desc limit 1);
        if not found then
          insert into public.lembretes (clinica_id, paciente_id, atendimento_id, tipo, data_prevista)
          values (new.clinica_id, new.paciente_id, new.id, 'retorno', v_data_retorno);
        end if;
      end if;
    end if;

  elsif new.status = 'realizado' and v_era_realizado then
    -- Valor editado (só a dona, ver tg_atendimento_regras): só comissão e imposto, com o % congelado
    if new.valor_fechado_centavos is distinct from old.valor_fechado_centavos then
      update public.custos_atendimento
         set valor_centavos = round(new.valor_fechado_centavos * percentual_bp / 10000.0)::bigint
       where atendimento_id = new.id and automatico and tipo in ('comissao', 'imposto') and percentual_bp is not null;
    end if;

  elsif v_era_realizado then
    delete from public.custos_atendimento where atendimento_id = new.id and automatico;
    update public.lembretes set status = 'ignorado'
     where atendimento_id = new.id and tipo = 'retorno' and status = 'pendente';
  end if;

  -- Lembretes de confirmação acompanham o atendimento
  if tg_op = 'UPDATE' then
    if new.status in ('cancelado', 'faltou', 'realizado') and new.status is distinct from old.status then
      update public.lembretes set status = 'ignorado'
       where atendimento_id = new.id and tipo = 'confirmacao' and status = 'pendente';
    elsif new.status = 'confirmado' and old.status = 'agendado' then
      update public.lembretes set status = 'feito', feito_em = now()
       where atendimento_id = new.id and tipo = 'confirmacao' and status = 'pendente';
    end if;

    if new.inicio is distinct from old.inicio and new.status in ('agendado', 'confirmado') then
      v_dia := (new.inicio at time zone 'America/Sao_Paulo')::date;
      -- reagendou para outro dia: a confirmação antiga perde o sentido
      update public.lembretes set status = 'ignorado'
       where atendimento_id = new.id and tipo = 'confirmacao' and status = 'pendente' and data_prevista <> v_dia - 1;
      -- voltou para um dia que já tinha confirmação (ignorada pelo reagendamento): reativa
      if new.status = 'agendado' then
        update public.lembretes set status = 'pendente', feito_em = null
         where atendimento_id = new.id and tipo = 'confirmacao' and status = 'ignorado' and data_prevista = v_dia - 1;
      end if;
      -- ... e uma nova é criada se a véspera já chegou (senão gerar_lembretes cria no dia certo)
      if new.status = 'agendado' and new.inicio > now() and v_dia - 1 <= public.hoje_sp()
         and not exists (select 1 from public.lembretes l
                          where l.atendimento_id = new.id and l.tipo = 'confirmacao' and l.data_prevista = v_dia - 1) then
        insert into public.lembretes (clinica_id, paciente_id, atendimento_id, tipo, data_prevista)
        values (new.clinica_id, new.paciente_id, new.id, 'confirmacao', v_dia - 1);
      end if;
    end if;
  end if;

  return null;
end;
$$;

create trigger automacoes after insert or update on public.atendimentos
  for each row execute function public.tg_atendimento_automacoes();

-- ---------------------------------------------------------------------------
-- Recebimentos: taxa calculada pelo banco no INSERT e no UPDATE, taxa manual só dona,
-- paciente do atendimento, nada acima do que falta, crédito parcelado sem taxa = bloqueio
-- ---------------------------------------------------------------------------
-- Taxa aplicável (bp e faixa usada). Erro amigável se for crédito parcelado sem faixa.
create or replace function public._taxa_aplicavel(
  p_clinica uuid,
  p_forma public.forma_pagamento,
  p_parcelas integer
)
returns table (taxa_bp integer, parcelas_faixa integer, cadastrada boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query
    select t.taxa_bp, t.parcelas::integer, true
      from public.taxas_forma_pagamento t
     where t.clinica_id = p_clinica and t.forma = p_forma and t.parcelas = p_parcelas;
  if found then return; end if;

  if p_forma = 'credito' and p_parcelas > 1 then
    return query
      select t.taxa_bp, t.parcelas::integer, true
        from public.taxas_forma_pagamento t
       where t.clinica_id = p_clinica and t.forma = 'credito' and t.parcelas > p_parcelas
       order by t.parcelas
       limit 1;
    if found then return; end if;
    raise exception 'Não há taxa cadastrada para crédito em %x (nem para mais parcelas). Peça à dona para cadastrar em Configurações › Taxas da maquininha.', p_parcelas
      using hint = 'taxa_nao_cadastrada';
  end if;

  return query
    select t.taxa_bp, t.parcelas::integer, true
      from public.taxas_forma_pagamento t
     where t.clinica_id = p_clinica and t.forma = p_forma and t.parcelas = 1;
  if found then return; end if;
  return query select 0, 1, false;
end;
$$;

create or replace function public.tg_recebimento_regras()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dona boolean;
  v_manual boolean;
  v_at record;
  v_outros bigint;
  v_devido bigint;
  v_bp integer;
begin
  if public.em_modo_sistema() then
    return new;
  end if;
  v_dona := app.uid() is null or public.tem_papel(new.clinica_id, '{dona}');

  if (tg_op = 'INSERT' or new.recebido_em is distinct from old.recebido_em)
     and new.recebido_em > public.hoje_sp() then
    raise exception 'A data do pagamento não pode ser no futuro.';
  end if;

  -- Ligação com o atendimento
  if new.atendimento_id is not null then
    select a.paciente_id, a.valor_fechado_centavos, a.status into v_at
      from public.atendimentos a
     where a.id = new.atendimento_id and a.clinica_id = new.clinica_id
       for update;
    if found then
      if new.paciente_id is distinct from v_at.paciente_id then
        raise exception 'O pagamento precisa ser da mesma paciente do atendimento.';
      end if;
      if tg_op = 'INSERT'
         or new.valor_centavos is distinct from old.valor_centavos
         or new.atendimento_id is distinct from old.atendimento_id then
        select coalesce(sum(r.valor_centavos), 0) into v_outros
          from public.recebimentos r
         where r.atendimento_id = new.atendimento_id
           and (tg_op = 'INSERT' or r.id <> new.id);
        v_devido := case when v_at.status in ('cancelado', 'faltou') then 0 else v_at.valor_fechado_centavos end;
        if v_outros + new.valor_centavos > v_devido then
          raise exception 'Valor maior que o que falta receber deste atendimento (falta %).',
            public.formatar_brl(greatest(v_devido - v_outros, 0));
        end if;
      end if;
    end if;
  end if;

  -- Taxa
  v_manual := case when tg_op = 'INSERT' then coalesce(new.taxa_valor_centavos, 0) > 0
                   else new.taxa_valor_centavos is distinct from old.taxa_valor_centavos end;
  if v_manual and not v_dona then
    raise exception 'Só a dona pode informar a taxa manualmente.' using errcode = '42501';
  end if;
  if not v_manual and (
    tg_op = 'INSERT'
    or (new.valor_centavos, new.forma, new.parcelas) is distinct from (old.valor_centavos, old.forma, old.parcelas)
  ) then
    select t.taxa_bp into v_bp from public._taxa_aplicavel(new.clinica_id, new.forma, new.parcelas) t;
    new.taxa_valor_centavos := round(new.valor_centavos * coalesce(v_bp, 0) / 10000.0)::bigint;
  end if;
  return new;
end;
$$;

create trigger regras before insert or update on public.recebimentos
  for each row execute function public.tg_recebimento_regras();

-- ---------------------------------------------------------------------------
-- Auditoria: trigger genérico (com `motivo` quando a RPC informa em app.motivo)
-- ---------------------------------------------------------------------------
create or replace function public.tg_auditoria()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb;
  v_old jsonb;
  v_clinica uuid;
  v_motivo text := nullif(current_setting('app.motivo', true), '');
  v_dados jsonb;
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_old := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  v_clinica := case when tg_table_name = 'clinicas' then (v_row ->> 'id')::uuid
                    else (v_row ->> 'clinica_id')::uuid end;
  v_dados := case tg_op
    when 'INSERT' then jsonb_build_object('depois', v_row)
    when 'DELETE' then jsonb_build_object('antes', v_old)
    else jsonb_build_object('antes', v_old, 'depois', v_row)
  end;
  if v_motivo is not null then
    v_dados := v_dados || jsonb_build_object('motivo', v_motivo);
  end if;

  insert into public.auditoria (clinica_id, user_id, tabela, registro_id, acao, dados)
  values (v_clinica, app.uid(), tg_table_name, (v_row ->> 'id')::uuid, tg_op, v_dados);
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'clinicas', 'membros', 'pacientes', 'procedimentos', 'comissoes', 'insumos',
    'atendimentos', 'taxas_forma_pagamento', 'recebimentos', 'custos_atendimento', 'despesas', 'saidas_caixa'
  ] loop
    execute format(
      'create trigger auditoria after insert or update or delete on public.%I for each row execute function public.tg_auditoria()', t);
  end loop;
end;
$$;
