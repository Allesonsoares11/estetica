-- =============================================================================
-- FUNDAÇÃO — helpers de segurança, RLS, views por papel e privilégios de app_usuario
--
-- A RLS controla LINHAS, não COLUNAS. Como todos os papéis do app (dona, recepção,
-- profissional) usam o mesmo papel do banco (`app_usuario`), "column privileges" não
-- distinguem um do outro. Por isso o desenho é:
--
--   * Tabelas com dados sensíveis (pacientes, atendimentos, procedimentos, insumos,
--     procedimento_insumos, lembretes) são lidas DIRETAMENTE só por dona/recepção (RLS).
--   * A profissional lê por VIEWS sem colunas sensíveis (rodam como o dono +
--     security_barrier, com o MESMO filtro de linhas da RLS escrito na view):
--       - pacientes_basico    : nome, nascimento, observações (alergias) — sem CPF/telefone/e-mail
--       - agenda_itens        : atendimentos com nomes; valor só para dona/recepção
--       - procedimentos_basico: sem preço
--       - pacientes_lista     : telefone/e-mail só para dona/recepção
--   * Profissional não escreve em atendimentos: muda o status pela RPC
--     mudar_status_atendimento (que passa pelas mesmas regras do trigger).
--   * membros.user_id: não é lido nem gravado por app_usuario (coluna tem_login no lugar;
--     a usuária encontra as próprias clínicas pela view minhas_participacoes).
--   * Funções: ninguém executa nada por padrão (revogado de PUBLIC); app_usuario recebe
--     EXECUTE só no que o app chama e no que as policies usam (fim deste arquivo e das
--     migrations seguintes).
-- =============================================================================

-- Funções novas não ficam executáveis por PUBLIC (vale para as próximas migrations).
alter default privileges revoke execute on functions from public;
revoke execute on all functions in schema public from public;
revoke execute on all functions in schema app from public;

-- ---------------------------------------------------------------------------
-- Helpers (SECURITY DEFINER, search_path fixo) — usados nas policies
-- ---------------------------------------------------------------------------
create or replace function public.is_membro(p_clinica_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.membros m
    where m.clinica_id = p_clinica_id
      and m.user_id = (select app.uid())
      and m.ativo
  );
$$;

create or replace function public.papel_na_clinica(p_clinica_id uuid)
returns public.papel_membro
language sql
stable
security definer
set search_path = ''
as $$
  select m.papel from public.membros m
  where m.clinica_id = p_clinica_id
    and m.user_id = (select app.uid())
    and m.ativo
  limit 1;
$$;

create or replace function public.tem_papel(p_clinica_id uuid, p_papeis public.papel_membro[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.papel_na_clinica(p_clinica_id) = any (p_papeis), false);
$$;

create or replace function public.membro_atual_id(p_clinica_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id from public.membros m
  where m.clinica_id = p_clinica_id
    and m.user_id = (select app.uid())
    and m.ativo
  limit 1;
$$;

-- Pode ver os dados de gestão (valores, contatos) desta clínica?
create or replace function public.ve_gestao(p_clinica_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.tem_papel(p_clinica_id, '{dona,recepcao}');
$$;

-- ---------------------------------------------------------------------------
-- RLS em TODAS as tabelas de negócio
-- ---------------------------------------------------------------------------
alter table public.clinicas enable row level security;
alter table public.membros enable row level security;
alter table public.pacientes enable row level security;
alter table public.procedimentos enable row level security;
alter table public.comissoes enable row level security;
alter table public.insumos enable row level security;
alter table public.procedimento_insumos enable row level security;
alter table public.atendimentos enable row level security;
alter table public.taxas_forma_pagamento enable row level security;
alter table public.recebimentos enable row level security;
alter table public.custos_atendimento enable row level security;
alter table public.despesas enable row level security;
alter table public.saidas_caixa enable row level security;
alter table public.lembretes enable row level security;
alter table public.modelos_mensagem enable row level security;
alter table public.auditoria enable row level security;

-- clinicas: todas leem; só a dona edita (insert somente via RPC criar_clinica; sem delete)
create policy clinicas_select on public.clinicas for select to app_usuario
  using (public.is_membro(id));
create policy clinicas_update on public.clinicas for update to app_usuario
  using (public.tem_papel(id, '{dona}')) with check (public.tem_papel(id, '{dona}'));

-- membros
create policy membros_select on public.membros for select to app_usuario
  using (public.is_membro(clinica_id));
create policy membros_insert on public.membros for insert to app_usuario
  with check (public.tem_papel(clinica_id, '{dona}'));
create policy membros_update on public.membros for update to app_usuario
  using (public.tem_papel(clinica_id, '{dona}')) with check (public.tem_papel(clinica_id, '{dona}'));
create policy membros_delete on public.membros for delete to app_usuario
  using (public.tem_papel(clinica_id, '{dona}'));

-- pacientes: dona/recepção leem e escrevem; só a dona exclui; profissional usa as views
create policy pacientes_select on public.pacientes for select to app_usuario
  using (public.tem_papel(clinica_id, '{dona,recepcao}'));
create policy pacientes_insert on public.pacientes for insert to app_usuario
  with check (public.tem_papel(clinica_id, '{dona,recepcao}'));
create policy pacientes_update on public.pacientes for update to app_usuario
  using (public.tem_papel(clinica_id, '{dona,recepcao}')) with check (public.tem_papel(clinica_id, '{dona,recepcao}'));
create policy pacientes_delete on public.pacientes for delete to app_usuario
  using (public.tem_papel(clinica_id, '{dona}'));

-- procedimentos / insumos / procedimento_insumos: dona/recepção leem; dona escreve
create policy procedimentos_select on public.procedimentos for select to app_usuario
  using (public.tem_papel(clinica_id, '{dona,recepcao}'));
create policy procedimentos_insert on public.procedimentos for insert to app_usuario
  with check (public.tem_papel(clinica_id, '{dona}'));
create policy procedimentos_update on public.procedimentos for update to app_usuario
  using (public.tem_papel(clinica_id, '{dona}')) with check (public.tem_papel(clinica_id, '{dona}'));
create policy procedimentos_delete on public.procedimentos for delete to app_usuario
  using (public.tem_papel(clinica_id, '{dona}'));

create policy insumos_select on public.insumos for select to app_usuario
  using (public.tem_papel(clinica_id, '{dona,recepcao}'));
create policy insumos_insert on public.insumos for insert to app_usuario
  with check (public.tem_papel(clinica_id, '{dona}'));
create policy insumos_update on public.insumos for update to app_usuario
  using (public.tem_papel(clinica_id, '{dona}')) with check (public.tem_papel(clinica_id, '{dona}'));
create policy insumos_delete on public.insumos for delete to app_usuario
  using (public.tem_papel(clinica_id, '{dona}'));

create policy procedimento_insumos_select on public.procedimento_insumos for select to app_usuario
  using (public.tem_papel(clinica_id, '{dona,recepcao}'));
create policy procedimento_insumos_insert on public.procedimento_insumos for insert to app_usuario
  with check (public.tem_papel(clinica_id, '{dona}'));
create policy procedimento_insumos_update on public.procedimento_insumos for update to app_usuario
  using (public.tem_papel(clinica_id, '{dona}')) with check (public.tem_papel(clinica_id, '{dona}'));
create policy procedimento_insumos_delete on public.procedimento_insumos for delete to app_usuario
  using (public.tem_papel(clinica_id, '{dona}'));

-- comissoes: somente dona
create policy comissoes_dona on public.comissoes for all to app_usuario
  using (public.tem_papel(clinica_id, '{dona}')) with check (public.tem_papel(clinica_id, '{dona}'));

-- atendimentos: dona/recepção (sem delete — atendimento nunca é excluído);
-- a profissional lê agenda_itens e muda o status pela RPC
create policy atendimentos_select on public.atendimentos for select to app_usuario
  using (public.tem_papel(clinica_id, '{dona,recepcao}'));
create policy atendimentos_insert on public.atendimentos for insert to app_usuario
  with check (public.tem_papel(clinica_id, '{dona,recepcao}'));
create policy atendimentos_update on public.atendimentos for update to app_usuario
  using (public.tem_papel(clinica_id, '{dona,recepcao}'))
  with check (public.tem_papel(clinica_id, '{dona,recepcao}'));

-- taxas_forma_pagamento: somente dona
create policy taxas_forma_pagamento_dona on public.taxas_forma_pagamento for all to app_usuario
  using (public.tem_papel(clinica_id, '{dona}')) with check (public.tem_papel(clinica_id, '{dona}'));

-- recebimentos: dona e recepção; exclusão/estorno só pela RPC estornar_recebimento
create policy recebimentos_select on public.recebimentos for select to app_usuario
  using (public.tem_papel(clinica_id, '{dona,recepcao}'));
create policy recebimentos_insert on public.recebimentos for insert to app_usuario
  with check (public.tem_papel(clinica_id, '{dona,recepcao}'));
create policy recebimentos_update on public.recebimentos for update to app_usuario
  using (public.tem_papel(clinica_id, '{dona,recepcao}')) with check (public.tem_papel(clinica_id, '{dona,recepcao}'));

-- custos_atendimento / despesas / saidas_caixa: somente dona
create policy custos_atendimento_dona on public.custos_atendimento for all to app_usuario
  using (public.tem_papel(clinica_id, '{dona}')) with check (public.tem_papel(clinica_id, '{dona}'));
create policy despesas_dona on public.despesas for all to app_usuario
  using (public.tem_papel(clinica_id, '{dona}')) with check (public.tem_papel(clinica_id, '{dona}'));
create policy saidas_caixa_dona on public.saidas_caixa for all to app_usuario
  using (public.tem_papel(clinica_id, '{dona}')) with check (public.tem_papel(clinica_id, '{dona}'));

-- lembretes: dona/recepção
create policy lembretes_select on public.lembretes for select to app_usuario
  using (public.tem_papel(clinica_id, '{dona,recepcao}'));
create policy lembretes_insert on public.lembretes for insert to app_usuario
  with check (public.tem_papel(clinica_id, '{dona,recepcao}'));
create policy lembretes_update on public.lembretes for update to app_usuario
  using (public.tem_papel(clinica_id, '{dona,recepcao}')) with check (public.tem_papel(clinica_id, '{dona,recepcao}'));
create policy lembretes_delete on public.lembretes for delete to app_usuario
  using (public.tem_papel(clinica_id, '{dona,recepcao}'));

-- modelos_mensagem: todas leem; dona escreve
create policy modelos_mensagem_select on public.modelos_mensagem for select to app_usuario
  using (public.is_membro(clinica_id));
create policy modelos_mensagem_insert on public.modelos_mensagem for insert to app_usuario
  with check (public.tem_papel(clinica_id, '{dona}'));
create policy modelos_mensagem_update on public.modelos_mensagem for update to app_usuario
  using (public.tem_papel(clinica_id, '{dona}')) with check (public.tem_papel(clinica_id, '{dona}'));
create policy modelos_mensagem_delete on public.modelos_mensagem for delete to app_usuario
  using (public.tem_papel(clinica_id, '{dona}'));

-- auditoria: somente dona lê; escrita apenas por trigger/RPC
create policy auditoria_select on public.auditoria for select to app_usuario
  using (public.tem_papel(clinica_id, '{dona}'));

-- ---------------------------------------------------------------------------
-- Views por papel (rodam como o dono, com o filtro de linhas escrito na própria view)
-- ---------------------------------------------------------------------------

-- Pacientes sem dados de contato/documento (todas as integrantes da clínica)
create view public.pacientes_basico
with (security_barrier = true)
as
select p.id, p.clinica_id, p.nome, p.data_nascimento, p.observacoes, p.ativo, p.consentimento_lgpd_em, p.created_at
  from public.pacientes p
 where public.is_membro(p.clinica_id);
comment on view public.pacientes_basico is
  'Pacientes sem CPF/telefone/e-mail. Dona/recepção leem a tabela pacientes; a profissional usa esta view.';

-- Atendimentos para listas/agenda: nomes prontos; valor só para dona/recepção;
-- profissional vê só os próprios.
create view public.agenda_itens
with (security_barrier = true)
as
select a.id, a.clinica_id, a.inicio, a.fim, a.status,
       a.paciente_id, a.procedimento_id, a.profissional_id,
       a.observacoes, a.motivo_cancelamento,
       p.nome as paciente_nome,
       pr.nome as procedimento_nome,
       m.nome as profissional_nome,
       m.cor as profissional_cor,
       case when public.ve_gestao(a.clinica_id) then a.valor_fechado_centavos end as valor_fechado_centavos
  from public.atendimentos a
  join public.pacientes p on p.id = a.paciente_id
  join public.procedimentos pr on pr.id = a.procedimento_id
  join public.membros m on m.id = a.profissional_id
 where public.ve_gestao(a.clinica_id)
    or (public.tem_papel(a.clinica_id, '{profissional}') and a.profissional_id = public.membro_atual_id(a.clinica_id));
comment on view public.agenda_itens is
  'Atendimentos com nomes (agenda). Profissional: só os próprios e sem valor. Dona/recepção: todos, com valor.';

create view public.procedimentos_basico
with (security_barrier = true)
as
select pr.id, pr.clinica_id, pr.nome, pr.descricao, pr.duracao_min, pr.dias_retorno, pr.ativo
  from public.procedimentos pr
 where public.is_membro(pr.clinica_id);
comment on view public.procedimentos_basico is 'Procedimentos sem preço (para a profissional).';

-- Lista de pacientes: contatos só para dona/recepção; visitas da profissional só dela.
create view public.pacientes_lista
with (security_barrier = true)
as
select
  p.id,
  p.clinica_id,
  p.nome,
  case when g.gestao then p.telefone end as telefone,
  case when g.gestao then p.email end as email,
  p.data_nascimento,
  p.ativo,
  (
    select max(a.inicio) from public.atendimentos a
     where a.paciente_id = p.id and a.clinica_id = p.clinica_id and a.status = 'realizado'
       and (g.gestao or a.profissional_id = g.eu)
  ) as ultima_visita,
  (
    select min(a.inicio) from public.atendimentos a
     where a.paciente_id = p.id and a.clinica_id = p.clinica_id and a.status in ('agendado', 'confirmado')
       and a.inicio >= now()
       and (g.gestao or a.profissional_id = g.eu)
  ) as proxima_visita
from public.pacientes p
cross join lateral (
  select public.ve_gestao(p.clinica_id) as gestao, public.membro_atual_id(p.clinica_id) as eu
) g
where public.is_membro(p.clinica_id);
comment on view public.pacientes_lista is
  'Lista de pacientes com última/próxima visita. Telefone/e-mail só para dona/recepção; a profissional vê só as visitas dela.';

-- As clínicas da própria usuária (substitui o filtro por user_id no app)
create view public.minhas_participacoes
with (security_barrier = true)
as
select m.id as membro_id, m.nome as membro_nome, m.papel, m.clinica_id, m.created_at,
       c.nome as clinica_nome, c.cor_primaria, c.logo_url
  from public.membros m
  join public.clinicas c on c.id = m.clinica_id
 where m.user_id = app.uid() and m.ativo;
comment on view public.minhas_participacoes is 'Clínicas em que a usuária logada é membro ativo.';

-- ---------------------------------------------------------------------------
-- Privilégios de app_usuario (tabelas sem grant = inacessíveis, mesmo com RLS)
-- ---------------------------------------------------------------------------
grant usage on schema public, app, extensions to app_usuario;

grant select, insert, update, delete on
  public.clinicas, public.pacientes, public.procedimentos, public.comissoes, public.insumos,
  public.procedimento_insumos, public.atendimentos, public.taxas_forma_pagamento, public.recebimentos,
  public.custos_atendimento, public.despesas, public.saidas_caixa, public.lembretes, public.modelos_mensagem
  to app_usuario;
grant select on public.auditoria to app_usuario;

-- membros: user_id não é lido nem gravado por app_usuario
grant select (id, clinica_id, nome, papel, cor, ativo, tem_login, created_at, updated_at) on public.membros to app_usuario;
grant insert (clinica_id, nome, papel, cor, ativo) on public.membros to app_usuario;
grant update (nome, papel, cor, ativo) on public.membros to app_usuario;
grant delete on public.membros to app_usuario;

-- views: só leitura
grant select on public.pacientes_basico, public.agenda_itens, public.procedimentos_basico,
  public.pacientes_lista, public.minhas_participacoes to app_usuario;

grant execute on function app.uid() to app_usuario;
grant execute on function public.is_membro(uuid) to app_usuario;
grant execute on function public.papel_na_clinica(uuid) to app_usuario;
grant execute on function public.tem_papel(uuid, public.papel_membro[]) to app_usuario;
grant execute on function public.membro_atual_id(uuid) to app_usuario;
grant execute on function public.ve_gestao(uuid) to app_usuario;
grant execute on function public.formatar_brl(bigint) to app_usuario;
grant execute on function public.em_modo_sistema() to app_usuario;
grant execute on function public.hoje_sp() to app_usuario;
grant execute on function public.normalizar_texto(text) to app_usuario;
grant execute on function extensions.unaccent(regdictionary, text) to app_usuario;
