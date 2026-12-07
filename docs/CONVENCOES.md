# Convenções do projeto

Leia este documento inteiro antes de começar. Ele existe para que os agentes de módulo
(Agenda, Pacientes/Procedimentos, Financeiro/Painel, Lembretes/Configurações) trabalhem
em paralelo sem conflito.

## 1. Stack e particularidades de versão

- **Next.js 16.4** (App Router, TypeScript strict, Tailwind v4, pasta `src/`), React 19.
  - O antigo `middleware.ts` agora se chama **`src/proxy.ts`** (função `proxy`).
  - `params` e `searchParams` de páginas são **Promises** (`const { id } = await params`).
  - `error.tsx` recebe `retry()` (preferível a `reset()`).
  - **`cacheComponents` está DESLIGADO** de propósito: todas as páginas do app são dinâmicas
    (leem cookies de sessão). Não use `"use cache"`. Depois de mutações, use
    `revalidatePath("/<modulo>")` ou `redirect()`.
  - Docs da versão instalada: `node_modules/next/dist/docs/`.
- **PostgreSQL 17 puro** (local: `docker compose`, ver README), acessado com **Kysely + `pg`**
  (`src/lib/db`). Sem Supabase: login próprio (`src/lib/auth`, scrypt + sessão em cookie), sem Storage.
- **Vitest** (testes unitários) e **pgTAP** (`npm run test:db`) para RLS/regras do banco.
- Ícones: `lucide-react`. Nada de bibliotecas de UI pesadas.

## 2. Estrutura de pastas e quem é dono de quê

```
src/
  proxy.ts                         # FUNDAÇÃO — sem cookie de sessão -> /login; renova o cookie
  app/
    layout.tsx, manifest.ts, ...   # FUNDAÇÃO
    (auth)/login|cadastro|criar-clinica, (auth)/actions.ts   # FUNDAÇÃO
    api/health/route.ts            # FUNDAÇÃO — health check (app + banco)
    (app)/layout.tsx, error.tsx, loading.tsx, actions.ts     # FUNDAÇÃO (shell, troca de clínica)
    (app)/page.tsx                 # Painel (Início)       -> agente Financeiro/Painel
    (app)/agenda/                  # Agenda                -> agente Agenda
    (app)/pacientes/               # Pacientes             -> agente Pacientes/Procedimentos
    (app)/procedimentos/           # Procedimentos/insumos -> agente Pacientes/Procedimentos
    (app)/financeiro/              # Financeiro            -> agente Financeiro/Painel
    (app)/lembretes/               # Lembretes             -> agente Lembretes/Configurações
    (app)/configuracoes/           # Configurações         -> agente Lembretes/Configurações
  components/
    ui/                            # FUNDAÇÃO — componentes base (importe de "@/components/ui")
    layout/                        # FUNDAÇÃO — AppShell e navegacao.ts
    auth/                          # FUNDAÇÃO
    <modulo>/                      # cada módulo: src/components/agenda/, pacientes/, procedimentos/,
                                   #   financeiro/, painel/, lembretes/, configuracoes/
  lib/
    db/index.ts      # FUNDAÇÃO — comUsuario() (RLS por requisição) e dbSistema (só login/sistema)
    db/tipos.ts      # GERADO (npm run db:types, kysely-codegen) — não edite à mão
    auth/            # FUNDAÇÃO — senha.ts (scrypt), sessao.ts (getSessao), limite.ts, cookie.ts
    contexto.ts      # getContexto(), exigirContexto(), exigirPapel(), exigirPapelPagina()
    permissoes.ts    # Papel, NOMES_PAPEL, permissoes.* (seguro no cliente)
    money.ts         # formatBRL, parseBRL, aplicarBp, formatPercentual, parsePercentual
    datas.ts         # fuso America/Sao_Paulo (formatarData, hojeSP, combinarDataHoraSP, intervaloDoMesSP...)
    whatsapp.ts      # linkWhatsApp, normalizarTelefoneBR, telefoneParaBanco, preencherModelo
    rotulos.ts       # rótulos pt-BR de TODOS os enums + opcoesDe()
    acoes.ts         # ResultadoAcao, mensagemDeErro()
    cn.ts            # cn(...classes)
    <modulo>/        # lógica pura de um módulo (ex.: lib/financeiro/lucro.ts + lucro.test.ts)
db/
  migrations/      # FUNDAÇÃO: 20261020000001..5_*.sql (NÃO ALTERAR; mudança = migration nova)
  tests/           # pgTAP: rls.test.sql, automacoes.test.sql (+ testes dos módulos)
  seed.sql         # FUNDAÇÃO
scripts/           # migrar, semear, resetar-banco, testar-banco, iniciar (contêiner), verificar-login
```

Regras para evitar conflito:

- Cada módulo mexe **somente** nas suas pastas: `src/app/(app)/<modulo>/`,
  `src/components/<modulo>/`, `src/lib/<modulo>/` e novas migrations/testes com o nome do módulo.
- Páginas: `src/app/(app)/<modulo>/page.tsx` (e subrotas, ex.: `pacientes/[id]/page.tsx`).
- Server actions: `src/app/(app)/<modulo>/actions.ts` (pode dividir em vários arquivos dentro da pasta do módulo).
- Componentes: `src/components/<modulo>/`.
- Arquivos da FUNDAÇÃO (`src/lib/*.ts`, `src/lib/db/*`, `src/lib/auth/*`, `src/components/ui/*`, `src/components/layout/*`, `proxy.ts`,
  layouts, `globals.css`, `seed.sql`, migrations existentes) são **somente leitura** para os módulos.
  Se precisar de algo novo compartilhado, crie no seu módulo ou relate a necessidade. Correções pequenas
  e óbvias (bug) podem ser feitas, mas **relate** no final.
- Precisa de um item novo na navegação? Relate (a navegação vive em `src/components/layout/navegacao.ts`).

## 3. Banco de dados

### Migrations

- **Agentes de módulo não alteram migrations existentes.** Se precisarem de mudança no banco, criam uma
  **nova** migration nomeada `<timestamp>_<modulo>_<descricao>.sql` (ex.:
  `20261021120000_agenda_bloqueios_horario.sql`) e relatam. Use timestamp atual (`YYYYMMDDHHMMSS`).
- Pasta `db/migrations/`, SQL puro. `npm run db:migrate` aplica as pendentes (cada arquivo numa transação,
  registradas em `public._migracoes`); `npm run db:reset` recria o banco local (tudo + seed). Depois:
  `npm run db:types`. Em produção o contêiner aplica as pendentes ao subir.
- Toda tabela nova: `clinica_id uuid not null references public.clinicas(id)` + índice, RLS habilitada
  com policies `to app_usuario` usando `is_membro`/`tem_papel`, **`grant` explícito** para `app_usuario`
  (nada é liberado por padrão), triggers `set_updated_at`/`clinica_imutavel` quando couber,
  FK composta `(x_id, clinica_id)` ao referenciar outra tabela de negócio, e um teste pgTAP.
- Toda função nova nasce **sem EXECUTE para ninguém** (default privileges): dê
  `grant execute ... to app_usuario` só no que o app chama ou as policies usam.

### Papéis do banco e usuária atual

- O app conecta com o **dono** das tabelas (`DATABASE_URL`) e, em cada requisição, `comUsuario()` abre uma
  transação com `set_config('role', 'app_usuario', true)` + `set_config('app.user_id', <id>, true)`.
  `app_usuario` é NOLOGIN e NOBYPASSRLS: policies, views e travas valem para ele.
- `app.uid()` (substitui o `auth.uid()` do Supabase) devolve a usuária da transação; nulo = rotina do
  sistema (seed, cron), que roda com a conexão do dono, sem trocar de papel.
- Login próprio: `usuarios` (e-mail citext, hash scrypt), `sessoes` (SHA-256 do token do cookie, 30 dias
  deslizantes) e `tentativas_login` (limite por e-mail+IP). Só o dono lê essas tabelas (`dbSistema`).

### Tabelas (schema `public`)

| Tabela | Observações |
|---|---|
| `clinicas` | `nome, telefone, logo_url, cor_primaria (#RRGGBB), aliquota_imposto_bp, horario_funcionamento` (jsonb `[{dia 0-6, abre, fecha}]`) |
| `usuarios` | `email` (citext, único), `nome`, `senha_hash` (scrypt) — contas de acesso; **só o dono** (`dbSistema`) |
| `sessoes` / `tentativas_login` | sessões (hash do token, `expira_em`) e falhas de login — **só o dono** |
| `membros` | `user_id` (nulo = profissional sem login; **não é lido nem gravado por app_usuario**), `tem_login` (gerada), `nome, papel, cor, ativo` |
| `pacientes` | `nome, telefone, email, data_nascimento, cpf, observacoes, consentimento_lgpd_em, ativo` |
| `procedimentos` | `nome, descricao, preco_centavos, duracao_min, dias_retorno, ativo` |
| `comissoes` | `membro_id?, procedimento_id?, comissao_bp` — **somente dona** (ver regra de comissão) |
| `insumos` | `nome, unidade, custo_unitario_centavos, ativo` |
| `procedimento_insumos` | ficha técnica: `procedimento_id, insumo_id, quantidade numeric(12,3)` |
| `atendimentos` | `paciente_id, profissional_id (membros), procedimento_id, inicio, fim, status, valor_fechado_centavos, motivo_cancelamento, observacoes, criado_por` |
| `taxas_forma_pagamento` | `forma, parcelas (1..24), taxa_bp` — **somente dona**. Único `(clinica_id, forma, parcelas)` |
| `recebimentos` | `atendimento_id?, paciente_id, tipo, forma, parcelas, valor_centavos, taxa_valor_centavos, recebido_em (date), observacoes` |
| `custos_atendimento` | `atendimento_id, tipo, descricao, valor_centavos, automatico, percentual_bp, insumo_id, quantidade, custo_unitario_centavos` — **somente dona**; linhas automáticas são congeladas |
| `despesas` | `categoria, descricao, valor_centavos, competencia (date, sempre dia 1), vencimento, pago_em, recorrente, origem_id` — **somente dona** |
| `saidas_caixa` | `tipo (compra_insumo/pagamento_comissao/outro_nao_lucro), descricao, valor_centavos, data_pagamento, membro_id?, insumo_id?, quantidade?` — **somente dona**; mexe só no caixa (Plano A) |
| `lembretes` | `paciente_id, atendimento_id?, tipo, data_prevista (date), status, feito_em, observacoes` |
| `modelos_mensagem` | `tipo (tipo_lembrete), texto` — único por `(clinica_id, tipo)`; criados por padrão para cada clínica |
| `auditoria` | `user_id, tabela, registro_id, acao (INSERT/UPDATE/DELETE/EXPORTACAO/ANONIMIZACAO), dados jsonb {antes, depois, motivo?}` — trigger/RPCs; **somente dona** lê |

Limites (CHECK/trigger): valores até R$ 10.000.000,00 (1e9 centavos); datas entre 2000 e 2100; atendimento até
2 anos à frente e no máximo 24 h; procedimento de 5 a 720 min; taxa ≤ valor; pagamentos e nascimento não podem ser no futuro.

### Views (rodam como o dono + security_barrier, com o mesmo filtro de linhas da RLS)

| View | Uso |
|---|---|
| `agenda_itens` | atendimentos com nomes prontos (paciente, procedimento, profissional, cor); `valor_fechado_centavos` só para dona/recepção; profissional vê só os próprios. **Use em telas compartilhadas por todos os papéis.** |
| `pacientes_basico` | pacientes sem CPF/telefone/e-mail (nome, nascimento, observações/alergias) — para a profissional |
| `procedimentos_basico` | procedimentos sem preço — para a profissional |
| `pacientes_lista` | lista com última/próxima visita; telefone/e-mail só para dona/recepção |
| `minhas_participacoes` | clínicas da usuária logada (substitui filtrar `membros.user_id`) |

Todas têm `id uuid`, `created_at`; a maioria tem `updated_at` (trigger). `clinica_id` não pode ser alterado (trigger).

### Enums

- `papel_membro`: `dona | recepcao | profissional`
- `status_atendimento`: `agendado | confirmado | realizado | faltou | cancelado`
- `tipo_recebimento`: `sinal | parcela | quitacao | avulso`
- `forma_pagamento`: `pix | dinheiro | debito | credito | boleto | outro`
- `tipo_custo_atendimento`: `insumo | comissao | taxa | imposto | outro`
- `tipo_saida_caixa`: `compra_insumo | pagamento_comissao | outro_nao_lucro`
- `categoria_despesa`: `aluguel | salario | conta | marketing | imposto | outro`
- `tipo_lembrete`: `retorno | confirmacao | feedback | aniversario | inativa`
- `status_lembrete`: `pendente | feito | ignorado`

Rótulos em português: `src/lib/rotulos.ts` (`ROTULO_STATUS_ATENDIMENTO`, `TOM_STATUS_ATENDIMENTO`, `ROTULO_FORMA_PAGAMENTO`, ...).

### Funções

| Função | Uso |
|---|---|
| `is_membro(clinica_id)` | membro ativo da clínica? (SECURITY DEFINER, usada nas policies) |
| `papel_na_clinica(clinica_id)` | papel do usuário atual na clínica |
| `tem_papel(clinica_id, papeis papel_membro[])` | ex.: `tem_papel(clinica_id, '{dona,recepcao}')` |
| `membro_atual_id(clinica_id)` | id em `membros` do usuário atual |
| `criar_clinica(nome, nome_dona)` → uuid | RPC do cadastro: cria clínica + membro dona + modelos de mensagem |
| `comissao_efetiva_bp(membro_id, procedimento_id)` → int | comissão aplicável (só retorna dados para a dona — RLS) |
| `mudar_status_atendimento(id, status, motivo?)` | RPC de status para TODOS os papéis (a profissional não tem UPDATE direto) |
| `receber_e_concluir(id, forma, parcelas)` | quita o que falta e marca realizado (uma transação) |
| `prever_taxa(clinica, forma, parcelas, valor)` → jsonb | taxa que será aplicada, antes de salvar (recepção não lê a tabela de taxas) |
| `estornar_recebimento(id, motivo)` | só dona; exclui o pagamento e registra o motivo na auditoria |
| `registrar_exportacao(clinica, arquivo)` | só dona; auditoria de exportação |
| `anonimizar_paciente(id)` | só dona; "Excluir dados da paciente (LGPD)": apaga dados pessoais (também na auditoria), mantém valores |
| `buscar_pacientes(clinica, termo)` | busca sem acento/maiúsculas por nome ou telefone (dona/recepção) |
| `salvar_procedimento(...)` / `adicionar_membro(...)` | gravações em várias tabelas, tudo ou nada |
| `lancar_despesas_recorrentes(clinica, mes)` | copia recorrentes do mês anterior sem duplicar (índice único + ON CONFLICT) |
| `gerar_lembretes(clinica, data)` | só hoje ± 1 dia; chamada ao abrir o Início e Lembretes |
| `gerar_lembretes_todas_clinicas(data)` | para cron, com a conexão do dono (app_usuario não executa) |
| `app.uid()` | usuária da transação (`app.user_id`); nulo = sistema |
| `normalizar_texto(text)` | minúsculas sem acento (imutável, usada em índices/buscas) |

Chamar uma função no app (dentro de `comUsuario`, com casts explícitos):
``sql`select public.fn(${a}::uuid, ${b}) as r`.execute(db)``.
Mensagens de erro das regras do banco vêm em português (`raise exception '...'`, código P0001 ou 42501 com
texto próprio); o driver lança a exceção e `mensagemDeErro(e)` repassa essas mensagens para a tela.

### Permissões (RLS + travas) — resumo

| Tabela | dona | recepcao | profissional |
|---|---|---|---|
| clinicas | lê/edita | lê | lê |
| membros | tudo (sem `user_id`) | lê | lê |
| pacientes | tudo | lê/cria/edita | — (usa `pacientes_basico`: sem CPF/telefone/e-mail) |
| procedimentos, insumos, procedimento_insumos | tudo | lê | — (usa `procedimentos_basico`, sem preço) |
| comissoes, taxas_forma_pagamento, custos_atendimento, despesas, saidas_caixa | tudo | — | — |
| atendimentos | lê/cria/edita, desfaz e reabre | lê/cria/edita (não desfaz, não reabre) | — direto; lê `agenda_itens` (só os seus, sem valor) e muda status pela RPC |
| recebimentos | tudo (exclusão só por `estornar_recebimento`) | lê/cria/edita (taxa sempre calculada) | — |
| lembretes | tudo | tudo | — |
| modelos_mensagem | tudo | lê | lê |
| auditoria | lê | — | — |

Travas do atendimento (`tg_atendimento_regras`, valem para qualquer caminho):
- transições: agendado → confirmado → realizado | faltou | cancelado; desfazer (realizado/faltou → confirmado)
  e reabrir (cancelado → agendado) só a dona; cancelar exige motivo e não é da profissional;
- "realizado" só depois do início; atendimento novo nasce agendado/confirmado;
- profissional só muda o status dos próprios atendimentos; cancelado não é editado (só reaberto);
- realizado/faltou: paciente, procedimento, profissional e horário congelados; valor só a dona;
  trocar paciente só a dona; valor nunca menor que o já recebido.

Recebimentos (`tg_recebimento_regras`): taxa recalculada no INSERT e no UPDATE; taxa manual só dona; paciente
precisa ser a do atendimento; não aceita valor acima do que falta; crédito parcelado sem taxa daquele número de
parcelas usa a menor faixa cadastrada acima, ou bloqueia pedindo para cadastrar.

Sem sessão não há `app.user_id`: a RLS não devolve nada. Não há API pública de banco: só o código do
servidor executa SQL, sempre com `comUsuario` (o `dbSistema` fica restrito a login/sessões/sistema).
Não há upload de arquivos (o Storage do Supabase foi removido).

### Automações no banco (não reimplemente no app)

- **Taxa do recebimento**: calculada pelo banco a partir de `taxas_forma_pagamento` (ver acima).
- **Atendimento realizado** (`tg_atendimento_automacoes`): grava e CONGELA em `custos_atendimento` insumos
  (custo do dia), comissão (`percentual_bp` do dia) e imposto (alíquota do dia), e cria/reativa o lembrete de
  retorno. Editar o valor de um realizado recalcula só comissão e imposto. Desfazer remove as linhas
  automáticas e ignora o retorno pendente; refazer recalcula com os valores do novo momento.
- **Confirmações**: cancelar/faltar/realizar ignora a confirmação pendente; reagendar para outro dia ignora a
  antiga e gera (ou reativa) a do novo dia; "paciente confirmou" marca como feita.
- **Auditoria**: trigger em clinicas, membros, pacientes, procedimentos, comissoes, insumos, atendimentos,
  taxas_forma_pagamento, recebimentos, custos_atendimento, despesas e saidas_caixa (com `motivo` quando houver).

## 4. Regras de negócio obrigatórias

- **Preços: cada clínica define os próprios.** O sistema NUNCA sugere, indica ou preenche preços de
  mercado. Nada de "preço sugerido", "média de mercado", placeholders com valores ou valores padrão de
  procedimento. Campos de preço começam vazios. O `valor_fechado_centavos` de um atendimento pode vir
  pré-preenchido com o `preco_centavos` **cadastrado pela própria clínica** para aquele procedimento.
- **Atendimento nunca é excluído**, só cancelado (`status = 'cancelado'` + `motivo_cancelamento`).
  Não existe policy de DELETE e um trigger bloqueia exclusão.
- **Comissão**: prioridade `regra membro+procedimento > regra do procedimento > padrão do membro > 0`.
  Valores de comissão só aparecem para a dona.
- **Lucro do atendimento (antes dos custos fixos)** = `valor_fechado − insumos − comissão − taxas − imposto`,
  tudo lido de `custos_atendimento` (congelado) e `recebimentos.taxa_valor_centavos`. A parte dos custos fixos
  é uma ESTIMATIVA pela capacidade (horário de funcionamento × profissionais) e aparece só como informação
  secundária. **Lucro do mês** = soma dos lucros − custos fixos do mês (exato). Ver `src/lib/financeiro/README.md`.
- Compras de insumo e pagamento de comissões vão em `saidas_caixa` (só caixa), nunca em despesas.
- "Ainda vão te pagar": uma só função (`carregarAReceber`) com total e parte do mês, no Início e no Financeiro.
- Profissional não vê nada financeiro (nem valores de comissão, preços ou valor do atendimento) nem
  CPF/telefone/e-mail das pacientes; vê nome, nascimento e observações (alergias).

## 5. Dinheiro, percentuais, datas e telefone

- **Dinheiro: SEMPRE inteiro em centavos.** Colunas terminam em `_centavos` (bigint; chega como `number`
  no TS). Nunca use float em reais. Exibir: `formatBRL(centavos)` → `"R$ 1.234,56"`. Entrada: componente
  `<MoneyInput name="valor" />` (envia centavos no FormData) ou `parseBRL("1.234,56")` → `123456`.
- **Percentuais: SEMPRE inteiro em basis points (bp).** Colunas terminam em `_bp`. `1% = 100`,
  `4,99% = 499`, `30% = 3000`. Use `aplicarBp(centavos, bp)` (arredonda ao centavo), `formatPercentual(bp)`
  e `parsePercentual("4,99")`.
- **Datas**: instantes em `timestamptz` (ex.: `atendimentos.inicio`); datas puras em `date`
  (`"AAAA-MM-DD"`, ex.: `recebido_em`, `data_prevista`, `competencia`). Exibição sempre no fuso
  `America/Sao_Paulo` com `src/lib/datas.ts`:
  - instante → `formatarData`, `formatarHora`, `formatarDataHora`, `dataSP`;
  - coluna date → `formatarDataISO("2026-10-20")` (nunca `new Date("2026-10-20")`, que vira dia 19 no Brasil);
  - formulário (data + hora local) → `combinarDataHoraSP(data, "14:30").toISOString()` para gravar;
  - filtros: `intervaloDoDiaSP(data)`, `intervaloDoMesSP("2026-10")` → `{ inicio, fim }` (fim exclusivo);
  - "hoje": `hojeSP()`; competência: `competencia(data)` → `"2026-10-01"`.
- **Telefone**: gravar só dígitos com DDD, sem +55 (`telefoneParaBanco("(11) 98765-4321")` →
  `"11987654321"`); exibir com `formatarTelefone`; WhatsApp com `linkWhatsApp(telefone, texto)`
  (`https://wa.me/55...?text=...`). Modelos: `preencherModelo(texto, { nome, procedimento, data, hora, clinica })`.

## 6. Contexto, papéis e server actions

```ts
// Página (Server Component)
import { exigirContexto, exigirPapelPagina } from "@/lib/contexto";
const ctx = await exigirContexto();            // { usuario, clinica, membro, papel, clinicas }
const ctx = await exigirPapelPagina(["dona"]); // sem o papel -> redireciona para "/"
```

```ts
// src/app/(app)/pacientes/actions.ts
"use server";
import { revalidatePath } from "next/cache";
import { exigirPapel, SemPermissaoError } from "@/lib/contexto";
import { mensagemDeErro, type ResultadoAcao } from "@/lib/acoes";
import { comUsuario } from "@/lib/db";

export async function salvarPaciente(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  let ctx;
  try {
    ctx = await exigirPapel(["dona", "recepcao"]); // 1. valida papel (a RLS também bloqueia)
  } catch (e) {
    if (e instanceof SemPermissaoError) return { ok: false, erro: e.message };
    throw e;
  }
  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) return { ok: false, erro: "Informe o nome.", campos: { nome: "Obrigatório" } };

  try {
    await comUsuario(ctx.usuario.id, (db) =>
      db.insertInto("pacientes").values({ clinica_id: ctx.clinica.id, nome }).execute(), // 2. SEMPRE clinica_id = ctx.clinica.id
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidatePath("/pacientes");
  return { ok: true, mensagem: "Paciente salva." };
}
```

- Sempre filtre consultas por `.where("clinica_id", "=", ctx.clinica.id)` (a usuária pode ter mais de uma
  clínica; a RLS garante isolamento, o filtro garante a clínica **atual**).
- Todo acesso ao banco de telas, actions e rotas passa por `comUsuario(ctx.usuario.id, (db) => ...)`
  (uma transação por chamada; em páginas, junte as leituras numa chamada só). **Nunca use `dbSistema`**
  nos módulos (ele ignora a RLS). Não chame `redirect()`/`notFound()` dentro do callback.
- Helpers de consulta recebem `db: Banco` (`import type { Banco } from "@/lib/db"`). Junções: `leftJoin`;
  listas aninhadas: `jsonArrayFrom`/`jsonObjectFrom` (`kysely/helpers/postgres`). `where(col, "in", [])`
  gera SQL inválido: trate a lista vazia antes. Colunas jsonb: grave `JSON.stringify(valor)`.
- Tipos que chegam do banco: bigint/numeric → `number`, date → `"AAAA-MM-DD"`, timestamptz → string ISO.
- Formulários: `useActionState(acao, null)` + `<SubmitButton>`; retorne `ResultadoAcao`.
- UI condicional por papel: `permissoes.verFinanceiro(papel)` etc. (`@/lib/permissoes`, seguro no cliente).

## 7. UI

- 100% português do Brasil (textos, mensagens de erro, datas, moeda). Trate a usuária no feminino
  neutro/acolhedor ("Bem-vinda", "Paciente salva") quando fizer sentido.
- **Mobile-first**: projete para 360px de largura primeiro; alvos de toque ≥ 44px; a barra inferior ocupa
  ~64px (o `main` já tem `pb-28`). Desktop: sidebar de 256px.
- Componentes base (`import { ... } from "@/components/ui"`): `Button`, `classesBotao` (para `<Link>`),
  `SubmitButton`, `Input`, `Textarea`, `Select` (prop `opcoes`), `MoneyInput`, `Card`, `Badge` (prop `tom`),
  `Modal`/`Sheet`, `EmptyState`, `PageHeader`, `Field`.
- Cores: use os tokens (`bg-fundo`, `bg-superficie`, `bg-superficie-2`, `border-borda`, `text-texto`,
  `text-texto-suave`, `bg-primaria`, `hover:bg-primaria-hover`, `bg-primaria-suave`, `text-sucesso`,
  `text-alerta`, `text-perigo`, `text-info` e variantes `-suave`). Títulos: `font-titulo`.
  Não use cores soltas do Tailwind (`pink-500`, `gray-700`...).
- Valores monetários alinhados à direita com `tabular-nums`.

## 8. Testes e verificação

```bash
npm run test        # Vitest (src/**/*.test.ts) — roda em TZ=UTC de propósito
npm run test:db     # pgTAP (db/tests/*.test.sql) — precisa do Postgres rodando (npm run db:up)
npm run lint
npm run typecheck
npm run build
npm run verificar   # tudo acima em sequência
npm run db:reset                   # recria o banco: migrations + seed
node --env-file=.env.local scripts/verificar-login.mjs http://localhost:3000   # login demo + RLS + telas
```

- Lógica pura (cálculos de lucro, datas de lembrete, etc.) vai em `src/lib/<modulo>/*.ts` com testes
  `*.test.ts` ao lado.
- Toda regra de acesso nova no banco ganha teste pgTAP em `db/tests/<modulo>.test.sql`
  (use fixtures próprias dentro de `begin; ... rollback;`, veja `rls.test.sql`). Para agir como uma usuária:
  `set local role app_usuario;` + `select set_config('app.user_id', '<uuid>', true);` (contas em `public.usuarios`).

## 9. Seed (dados de desenvolvimento)

| Login (senha `Demo@1234`) | Papel | Clínica |
|---|---|---|
| `demo@estetica.app` | dona (Mariana Alves) | Clínica Demo `11111111-1111-1111-1111-111111111111` |
| `recepcao@estetica.app` | recepcao (Juliana Costa) | Clínica Demo |
| `profissional@estetica.app` | profissional (Camila Rocha) | Clínica Demo |
| `dona.b@estetica.app` | dona (Beatriz Lima) | Clínica Teste B `22222222-2222-2222-2222-222222222222` |

Clínica Demo (realista, lucro positivo): Mariana (dona) e 3 profissionais atendem (Camila com login; Bianca e
Larissa sem login), Juliana na recepção; horário seg–sex 09–19 e sáb 09–14; 10 procedimentos e 9 insumos
(preços/custos da própria clínica demo); comissões 30–35% (20% nos injetáveis da Camila); taxas pix/dinheiro 0,
débito 1,49% e crédito 1x a 12x; 120 pacientes; ~6 meses de atendimentos (70–80 realizados/mês, ~R$ 40–50 mil)
com faltas/cancelamentos e alguns pagamentos pendentes; agenda das próximas 2 semanas; despesas fixas
(~R$ 9 mil/mês); compras de insumo e comissões pagas (Plano A); lembretes. Números pseudoaleatórios com semente
fixa; datas relativas a `now()` — rode `npm run db:reset` para atualizar. Em produção, o seed só roda com
`SEMEAR_DEMO=1` e nunca sobrescreve uma Clínica Demo existente.
