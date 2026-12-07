-- =============================================================================
-- LEMBRETES — geração automática e idempotente de lembretes
--
-- gerar_lembretes(p_clinica, p_data) cria, SEM DUPLICAR (pode ser chamada várias
-- vezes no mesmo dia), os lembretes do dia p_data (padrão: hoje em São Paulo; só
-- hoje ± 1 dia):
--
--   * CONFIRMAÇÃO: atendimentos 'agendado' para o dia seguinte (p_data + 1), uma por
--     dia de atendimento (reagendou = nova confirmação). data_prevista = véspera.
--     Repescagem: atendimentos 'agendado' de HOJE que ainda vão acontecer e não
--     tiveram lembrete — entram como atrasados.
--   * FEEDBACK: atendimentos 'realizado' há 3 dias. data_prevista = atendimento + 3.
--     Repescagem: realizados entre 3 e 7 dias atrás que não tiveram feedback.
--   * ANIVERSÁRIO: pacientes ativas que fazem aniversário em p_data
--     (nascidas em 29/02 são lembradas em 28/02 nos anos não bissextos).
--   * INATIVA: pacientes ativas cujo último atendimento realizado foi há 60 dias ou
--     mais, sem atendimento futuro (agendado/confirmado) e sem lembrete de inativa
--     nos últimos 60 dias. O lembrete aponta para o último atendimento realizado
--     (para a mensagem citar o procedimento). Pacientes que nunca foram atendidas
--     não entram (são contatos, não clientes inativas).
--   * RETORNO: NÃO é gerado aqui — o trigger tg_atendimento_automacoes já cria.
--
-- Idempotência: cada tipo verifica se já existe lembrete equivalente (qualquer
-- status, para respeitar "Feito"/"Ignorar"); um advisory lock por clínica
-- serializa chamadas simultâneas (duas abas abrindo /lembretes ao mesmo tempo).
--
-- Por que SECURITY DEFINER (com checagem explícita de papel):
--   1. a geração é uma rotina do sistema que precisa enxergar TODOS os atendimentos
--      e pacientes da clínica, independente de quem abriu a tela;
--   2. precisa poder rodar sem usuária logada (cron, ver abaixo);
--   3. o isolamento é garantido por: checagem tem_papel(p_clinica, dona/recepcao)
--      (mesmos papéis que podem inserir lembretes pela RLS), search_path vazio e
--      TODAS as consultas filtradas por clinica_id = p_clinica.
--   A função interna _gerar_lembretes_clinica não é executável por app_usuario.
--
-- Rotina diária (hoje a geração acontece ao abrir o Início e /lembretes): rodar com a
-- conexão do dono (sem trocar para app_usuario), por exemplo num cron do servidor:
--   psql "$DATABASE_URL" -c 'select public.gerar_lembretes_todas_clinicas()'
-- =============================================================================

create or replace function public._gerar_lembretes_clinica(p_clinica uuid, p_data date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer := 0;
  v_n integer;
begin
  if p_clinica is null or p_data is null then
    return 0;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('gerar_lembretes:' || p_clinica::text, 0));

  -- CONFIRMAÇÃO (uma por dia de atendimento: se reagendar para outro dia, gera de novo)
  insert into public.lembretes (clinica_id, paciente_id, atendimento_id, tipo, data_prevista)
  select a.clinica_id, a.paciente_id, a.id, 'confirmacao',
         (a.inicio at time zone 'America/Sao_Paulo')::date - 1
    from public.atendimentos a
   where a.clinica_id = p_clinica
     and a.status = 'agendado'
     and (
       (a.inicio at time zone 'America/Sao_Paulo')::date = p_data + 1
       or ((a.inicio at time zone 'America/Sao_Paulo')::date = p_data and a.inicio > now())
     )
     and not exists (
       select 1 from public.lembretes l
        where l.clinica_id = p_clinica and l.atendimento_id = a.id and l.tipo = 'confirmacao'
          and l.data_prevista = (a.inicio at time zone 'America/Sao_Paulo')::date - 1
     );
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- FEEDBACK
  insert into public.lembretes (clinica_id, paciente_id, atendimento_id, tipo, data_prevista)
  select a.clinica_id, a.paciente_id, a.id, 'feedback',
         (a.inicio at time zone 'America/Sao_Paulo')::date + 3
    from public.atendimentos a
   where a.clinica_id = p_clinica
     and a.status = 'realizado'
     and (a.inicio at time zone 'America/Sao_Paulo')::date between p_data - 7 and p_data - 3
     and not exists (
       select 1 from public.lembretes l
        where l.clinica_id = p_clinica and l.atendimento_id = a.id and l.tipo = 'feedback'
     );
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- ANIVERSÁRIO
  insert into public.lembretes (clinica_id, paciente_id, tipo, data_prevista)
  select p.clinica_id, p.id, 'aniversario', p_data
    from public.pacientes p
   where p.clinica_id = p_clinica
     and p.ativo
     and p.data_nascimento is not null
     and (
       to_char(p.data_nascimento, 'MM-DD') = to_char(p_data, 'MM-DD')
       or (
         to_char(p.data_nascimento, 'MM-DD') = '02-29'
         and to_char(p_data, 'MM-DD') = '02-28'
         and to_char(p_data + 1, 'MM-DD') = '03-01'
       )
     )
     and not exists (
       select 1 from public.lembretes l
        where l.clinica_id = p_clinica and l.paciente_id = p.id and l.tipo = 'aniversario'
          and extract(year from l.data_prevista) = extract(year from p_data)
     );
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  -- INATIVA
  insert into public.lembretes (clinica_id, paciente_id, atendimento_id, tipo, data_prevista)
  select p.clinica_id, p.id, u.id, 'inativa', p_data
    from public.pacientes p
    join lateral (
      select a.id, (a.inicio at time zone 'America/Sao_Paulo')::date as dia
        from public.atendimentos a
       where a.clinica_id = p_clinica and a.paciente_id = p.id and a.status = 'realizado'
       order by a.inicio desc
       limit 1
    ) u on true
   where p.clinica_id = p_clinica
     and p.ativo
     and u.dia <= p_data - 60
     and not exists (
       select 1 from public.atendimentos f
        where f.clinica_id = p_clinica and f.paciente_id = p.id
          and f.status in ('agendado', 'confirmado')
          and (f.inicio at time zone 'America/Sao_Paulo')::date >= p_data
     )
     and not exists (
       select 1 from public.lembretes l
        where l.clinica_id = p_clinica and l.paciente_id = p.id and l.tipo = 'inativa'
          and l.data_prevista > p_data - 60
     );
  get diagnostics v_n = row_count;
  v_total := v_total + v_n;

  return v_total;
end;
$$;

-- RPC chamada pelo app (ao abrir o Início e /lembretes). Retorna quantos lembretes foram criados.
create or replace function public.gerar_lembretes(
  p_clinica uuid,
  p_data date default ((now() at time zone 'America/Sao_Paulo')::date)
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_data date := coalesce(p_data, public.hoje_sp());
begin
  if not public.tem_papel(p_clinica, '{dona,recepcao}') then
    raise exception 'Sem permissão para gerar lembretes desta clínica' using errcode = '42501';
  end if;
  if v_data not between public.hoje_sp() - 1 and public.hoje_sp() + 1 then
    raise exception 'Os lembretes só podem ser gerados para hoje (ou um dia antes/depois).' using errcode = '22023';
  end if;
  return public._gerar_lembretes_clinica(p_clinica, v_data);
end;
$$;
grant execute on function public.gerar_lembretes(uuid, date) to app_usuario;

-- Para o cron (conexão do dono): gera para todas as clínicas. Não executável por app_usuario.
create or replace function public.gerar_lembretes_todas_clinicas(
  p_data date default ((now() at time zone 'America/Sao_Paulo')::date)
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer := 0;
  v_clinica uuid;
begin
  for v_clinica in select c.id from public.clinicas c loop
    v_total := v_total + public._gerar_lembretes_clinica(v_clinica, p_data);
  end loop;
  return v_total;
end;
$$;
