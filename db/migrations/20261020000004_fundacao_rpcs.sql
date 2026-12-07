-- =============================================================================
-- FUNDAÇÃO — funções chamadas pelo app (RPCs). Executadas como app_usuario.
--   SECURITY DEFINER: checam o papel explicitamente (tem_papel) antes de agir.
--   SECURITY INVOKER: a RLS e as travas valem normalmente (tudo ou nada numa transação).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Modelos de mensagem padrão (texto, sem preços). Interna: criar_clinica e seed.
-- ---------------------------------------------------------------------------
create or replace function public.criar_modelos_padrao(p_clinica_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.modelos_mensagem (clinica_id, tipo, texto) values
    (p_clinica_id, 'retorno', 'Olá, {nome}! Tudo bem? Aqui é da {clinica}. Já está na hora do retorno da sua sessão de {procedimento}. Vamos agendar?'),
    (p_clinica_id, 'confirmacao', 'Olá, {nome}! Passando para confirmar seu horário de {procedimento} em {data} às {hora}, na {clinica}. Podemos confirmar?'),
    (p_clinica_id, 'feedback', 'Oi, {nome}! Como você está se sentindo depois da sua sessão de {procedimento}? Sua opinião é muito importante para a {clinica}.'),
    (p_clinica_id, 'aniversario', 'Feliz aniversário, {nome}! Toda a equipe da {clinica} deseja um dia lindo para você.'),
    (p_clinica_id, 'inativa', 'Oi, {nome}! Sentimos sua falta aqui na {clinica}. Que tal agendar um horário para se cuidar?')
  on conflict (clinica_id, tipo) do nothing;
$$;

-- ---------------------------------------------------------------------------
-- criar_clinica — cria clínica + membro dona para a usuária logada
-- ---------------------------------------------------------------------------
create or replace function public.criar_clinica(nome text, nome_dona text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := app.uid();
  v_clinica uuid;
begin
  if v_user is null then
    raise exception 'Usuário não autenticado' using errcode = '42501';
  end if;
  if coalesce(trim(nome), '') = '' or coalesce(trim(nome_dona), '') = '' then
    raise exception 'Informe o nome da clínica e o seu nome' using errcode = '22023';
  end if;

  insert into public.clinicas (nome) values (trim(nome)) returning id into v_clinica;
  insert into public.membros (clinica_id, user_id, nome, papel)
    values (v_clinica, v_user, trim(nome_dona), 'dona');
  perform public.criar_modelos_padrao(v_clinica);
  return v_clinica;
end;
$$;

-- ---------------------------------------------------------------------------
-- Status do atendimento (todos os papéis). A profissional não tem UPDATE direto na tabela.
-- ---------------------------------------------------------------------------
create or replace function public.mudar_status_atendimento(
  p_id uuid,
  p_status public.status_atendimento,
  p_motivo text default null
)
returns public.status_atendimento
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_at record;
begin
  select a.id, a.clinica_id, a.profissional_id, a.status into v_at
    from public.atendimentos a where a.id = p_id;
  if not found or not (
    public.tem_papel(v_at.clinica_id, '{dona,recepcao}')
    or (public.tem_papel(v_at.clinica_id, '{profissional}') and v_at.profissional_id = public.membro_atual_id(v_at.clinica_id))
  ) then
    raise exception 'Atendimento não encontrado.' using errcode = '42501';
  end if;
  if v_at.status = p_status then
    return p_status;
  end if;

  update public.atendimentos
     set status = p_status,
         motivo_cancelamento = case when p_status = 'cancelado' then nullif(trim(p_motivo), '') else null end
   where id = p_id;
  return p_status;
end;
$$;

-- "Receber e concluir": quita o que falta e marca como realizado numa única transação.
-- SECURITY INVOKER: RLS (dona/recepção) e as travas dos triggers valem normalmente.
create or replace function public.receber_e_concluir(
  p_id uuid,
  p_forma public.forma_pagamento,
  p_parcelas integer default 1
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v record;
  v_falta bigint;
begin
  select a.id, a.clinica_id, a.paciente_id, a.status, a.valor_fechado_centavos into v
    from public.atendimentos a where a.id = p_id;
  if not found then
    raise exception 'Atendimento não encontrado.' using errcode = '42501';
  end if;
  if v.status not in ('agendado', 'confirmado') then
    raise exception 'Este atendimento não está em aberto.';
  end if;

  update public.atendimentos set status = 'realizado' where id = p_id;

  select greatest(v.valor_fechado_centavos - coalesce(sum(r.valor_centavos), 0), 0) into v_falta
    from public.recebimentos r where r.atendimento_id = p_id;
  if v_falta > 0 then
    insert into public.recebimentos (clinica_id, atendimento_id, paciente_id, tipo, forma, parcelas, valor_centavos)
    values (v.clinica_id, p_id, v.paciente_id, 'quitacao', p_forma,
            case when p_forma = 'credito' then greatest(1, least(coalesce(p_parcelas, 1), 24)) else 1 end, v_falta);
  end if;
  return v_falta;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pagamentos
-- ---------------------------------------------------------------------------
-- Para a tela de pagamento mostrar a taxa ANTES de salvar (recepção não lê a tabela de taxas).
create or replace function public.prever_taxa(
  p_clinica uuid,
  p_forma public.forma_pagamento,
  p_parcelas integer,
  p_valor_centavos bigint
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v record;
begin
  if not public.tem_papel(p_clinica, '{dona,recepcao}') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  begin
    select * into v from public._taxa_aplicavel(p_clinica, p_forma, greatest(1, least(coalesce(p_parcelas, 1), 24)));
  exception when raise_exception then
    return jsonb_build_object('ok', false, 'erro', sqlerrm);
  end;
  return jsonb_build_object(
    'ok', true,
    'taxa_bp', v.taxa_bp,
    'parcelas_faixa', v.parcelas_faixa,
    'cadastrada', v.cadastrada,
    'taxa_centavos', round(greatest(coalesce(p_valor_centavos, 0), 0) * v.taxa_bp / 10000.0)::bigint
  );
end;
$$;

-- Estorno/exclusão de recebimento (só dona, com motivo)
create or replace function public.estornar_recebimento(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clinica uuid;
begin
  select r.clinica_id into v_clinica from public.recebimentos r where r.id = p_id;
  if v_clinica is null or not public.tem_papel(v_clinica, '{dona}') then
    raise exception 'Só a dona pode estornar um pagamento.' using errcode = '42501';
  end if;
  if coalesce(trim(p_motivo), '') = '' then
    raise exception 'Conte o motivo do estorno.';
  end if;
  perform set_config('app.motivo', left(trim(p_motivo), 500), true);
  delete from public.recebimentos where id = p_id;
  perform set_config('app.motivo', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Auditoria de exportação e LGPD
-- ---------------------------------------------------------------------------
create or replace function public.registrar_exportacao(p_clinica uuid, p_arquivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.tem_papel(p_clinica, '{dona}') then
    raise exception 'Só a dona pode exportar os dados.' using errcode = '42501';
  end if;
  insert into public.auditoria (clinica_id, user_id, tabela, registro_id, acao, dados)
  values (p_clinica, app.uid(), 'exportacao', null, 'EXPORTACAO',
          jsonb_build_object('arquivo', left(coalesce(p_arquivo, ''), 100)));
end;
$$;

-- "Excluir dados da paciente (LGPD)": anonimiza o cadastro e o histórico da auditoria,
-- mantendo os números financeiros (atendimentos/recebimentos continuam somando).
create or replace function public.anonimizar_paciente(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clinica uuid;
  v_nome constant text := 'Paciente removida (LGPD)';
  v_mascara_pac constant jsonb := jsonb_build_object(
    'nome', 'Paciente removida (LGPD)', 'telefone', null, 'email', null, 'cpf', null,
    'observacoes', null, 'data_nascimento', null);
  v_mascara_outros constant jsonb := jsonb_build_object('observacoes', null, 'motivo_cancelamento', null);
begin
  select p.clinica_id into v_clinica from public.pacientes p where p.id = p_id;
  if v_clinica is null or not public.tem_papel(v_clinica, '{dona}') then
    raise exception 'Só a dona pode excluir os dados de uma paciente.' using errcode = '42501';
  end if;

  perform set_config('app.sistema', 'on', true);
  update public.pacientes
     set nome = v_nome, telefone = null, email = null, cpf = null, observacoes = null,
         data_nascimento = null, consentimento_lgpd_em = null, ativo = false
   where id = p_id;
  update public.atendimentos set observacoes = null,
         motivo_cancelamento = case when motivo_cancelamento is null then null else 'Removido (LGPD)' end
   where paciente_id = p_id;
  update public.recebimentos set observacoes = null where paciente_id = p_id and observacoes is not null;
  update public.lembretes set observacoes = null where paciente_id = p_id and observacoes is not null;
  perform set_config('app.sistema', '', true);

  -- Limpa o histórico (inclusive as linhas que as atualizações acima acabaram de gerar)
  update public.auditoria a
     set dados = (
       select coalesce(jsonb_object_agg(k, case when k in ('antes', 'depois') and jsonb_typeof(v) = 'object'
                                               then v || (case when a.tabela = 'pacientes' then v_mascara_pac else v_mascara_outros end)
                                               else v end), '{}'::jsonb)
         from jsonb_each(a.dados) e(k, v)
     )
   where a.clinica_id = v_clinica
     and a.dados is not null
     and (
       (a.tabela = 'pacientes' and a.registro_id = p_id)
       or (a.tabela in ('atendimentos', 'recebimentos', 'lembretes')
           and (a.dados -> 'antes' ->> 'paciente_id' = p_id::text or a.dados -> 'depois' ->> 'paciente_id' = p_id::text))
     );

  insert into public.auditoria (clinica_id, user_id, tabela, registro_id, acao, dados)
  values (v_clinica, app.uid(), 'pacientes', p_id, 'ANONIMIZACAO',
          jsonb_build_object('motivo', 'Dados pessoais excluídos a pedido (LGPD). Valores financeiros mantidos.'));
end;
$$;

-- Busca da agenda: "araujo" acha "Araújo" (nome) e dígitos acham o telefone.
-- SECURITY INVOKER: a RLS de pacientes vale (só dona/recepção leem).
create or replace function public.buscar_pacientes(p_clinica uuid, p_termo text, p_limite integer default 8)
returns table (id uuid, nome text, telefone text)
language sql
stable
set search_path = ''
as $$
  with t as (
    select public.normalizar_texto(coalesce(p_termo, '')) as termo,
           regexp_replace(coalesce(p_termo, ''), '\D', '', 'g') as digitos
  )
  select p.id, p.nome, p.telefone
    from public.pacientes p, t
   where p.clinica_id = p_clinica
     and p.ativo
     and length(t.termo) >= 2
     and (
       (length(t.digitos) >= 3 and t.digitos = regexp_replace(coalesce(p_termo, ''), '[\s().+-]', '', 'g')
        and p.telefone like '%' || t.digitos || '%')
       or (
         -- todas as palavras do termo precisam aparecer no nome (qualquer ordem)
         not exists (
           select 1 from unnest(string_to_array(t.termo, ' ')) w
            where w <> '' and position(w in public.normalizar_texto(p.nome)) = 0
         )
       )
     )
   order by p.nome
   limit greatest(1, least(coalesce(p_limite, 8), 50));
$$;

-- ---------------------------------------------------------------------------
-- Financeiro: despesas recorrentes (atômico, sem duplicar com cliques concorrentes)
-- ---------------------------------------------------------------------------
create or replace function public.lancar_despesas_recorrentes(p_clinica uuid, p_mes date)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_mes date := date_trunc('month', p_mes)::date;
  v_n integer;
begin
  if not public.tem_papel(p_clinica, '{dona}') then
    raise exception 'Só a dona lança despesas.' using errcode = '42501';
  end if;
  insert into public.despesas
    (clinica_id, categoria, descricao, valor_centavos, competencia, vencimento, pago_em, recorrente, origem_id)
  select d.clinica_id, d.categoria, d.descricao, d.valor_centavos, v_mes,
         (d.vencimento + interval '1 month')::date, null, true, d.id
    from public.despesas d
   where d.clinica_id = p_clinica
     and d.competencia = (v_mes - interval '1 month')::date
     and d.recorrente
     and not exists (
       select 1 from public.despesas x
        where x.clinica_id = p_clinica and x.competencia = v_mes and x.categoria = d.categoria
          and public.normalizar_texto(x.descricao) = public.normalizar_texto(d.descricao)
     )
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Gravações em várias tabelas (tudo ou nada). SECURITY INVOKER: a RLS (só dona) vale.
-- ---------------------------------------------------------------------------
create or replace function public.salvar_procedimento(
  p_clinica uuid,
  p_id uuid,
  p_nome text,
  p_descricao text,
  p_preco_centavos bigint,
  p_duracao_min integer,
  p_dias_retorno integer,
  p_comissao_bp integer,
  p_ficha jsonb
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_ficha jsonb := coalesce(p_ficha, '[]'::jsonb);
begin
  if not public.tem_papel(p_clinica, '{dona}') then
    raise exception 'Só a dona da clínica pode alterar procedimentos e insumos.' using errcode = '42501';
  end if;
  if jsonb_typeof(v_ficha) <> 'array' then
    raise exception 'Lista de insumos inválida.';
  end if;

  if p_id is null then
    insert into public.procedimentos (clinica_id, nome, descricao, preco_centavos, duracao_min, dias_retorno)
    values (p_clinica, p_nome, p_descricao, p_preco_centavos, p_duracao_min, p_dias_retorno)
    returning id into v_id;
  else
    update public.procedimentos
       set nome = p_nome, descricao = p_descricao, preco_centavos = p_preco_centavos,
           duracao_min = p_duracao_min, dias_retorno = p_dias_retorno
     where id = p_id and clinica_id = p_clinica
    returning id into v_id;
    if v_id is null then
      raise exception 'Procedimento não encontrado.';
    end if;
  end if;

  delete from public.procedimento_insumos pi
   where pi.procedimento_id = v_id
     and pi.insumo_id not in (select (e ->> 'insumo_id')::uuid from jsonb_array_elements(v_ficha) e);
  insert into public.procedimento_insumos (clinica_id, procedimento_id, insumo_id, quantidade)
  select p_clinica, v_id, (e ->> 'insumo_id')::uuid, (e ->> 'quantidade')::numeric
    from jsonb_array_elements(v_ficha) e
  on conflict (procedimento_id, insumo_id) do update set quantidade = excluded.quantidade;

  if p_comissao_bp is null then
    delete from public.comissoes where clinica_id = p_clinica and procedimento_id = v_id and membro_id is null;
  else
    insert into public.comissoes (clinica_id, membro_id, procedimento_id, comissao_bp)
    values (p_clinica, null, v_id, p_comissao_bp)
    on conflict (clinica_id, membro_id, procedimento_id) do update set comissao_bp = excluded.comissao_bp;
  end if;
  return v_id;
end;
$$;

create or replace function public.adicionar_membro(
  p_clinica uuid,
  p_nome text,
  p_papel public.papel_membro,
  p_comissao_bp integer default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.tem_papel(p_clinica, '{dona}') then
    raise exception 'Somente a dona da clínica pode alterar a equipe.' using errcode = '42501';
  end if;
  if p_papel = 'dona' then
    raise exception 'Para adicionar outra dona, use o convite por e-mail.';
  end if;
  insert into public.membros (clinica_id, nome, papel) values (p_clinica, trim(p_nome), p_papel) returning id into v_id;
  if p_comissao_bp is not null then
    insert into public.comissoes (clinica_id, membro_id, procedimento_id, comissao_bp)
    values (p_clinica, v_id, null, p_comissao_bp);
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Quem executa o quê (criar_modelos_padrao e _taxa_aplicavel são internas)
-- ---------------------------------------------------------------------------
grant execute on function public.criar_clinica(text, text) to app_usuario;
grant execute on function public.mudar_status_atendimento(uuid, public.status_atendimento, text) to app_usuario;
grant execute on function public.receber_e_concluir(uuid, public.forma_pagamento, integer) to app_usuario;
grant execute on function public.prever_taxa(uuid, public.forma_pagamento, integer, bigint) to app_usuario;
grant execute on function public.estornar_recebimento(uuid, text) to app_usuario;
grant execute on function public.registrar_exportacao(uuid, text) to app_usuario;
grant execute on function public.anonimizar_paciente(uuid) to app_usuario;
grant execute on function public.buscar_pacientes(uuid, text, integer) to app_usuario;
grant execute on function public.lancar_despesas_recorrentes(uuid, date) to app_usuario;
grant execute on function public.salvar_procedimento(uuid, uuid, text, text, bigint, integer, integer, integer, jsonb) to app_usuario;
grant execute on function public.adicionar_membro(uuid, text, public.papel_membro, integer) to app_usuario;
