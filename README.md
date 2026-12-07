# Estética — SaaS de gestão para clínicas de estética

[![CI](https://github.com/Allesonsoares11/estetica/actions/workflows/ci.yml/badge.svg)](https://github.com/Allesonsoares11/estetica/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js_16-000?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=fff)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_17-4169E1?logo=postgresql&logoColor=fff)
![Tailwind](https://img.shields.io/badge/Tailwind_v4-06B6D4?logo=tailwindcss&logoColor=fff)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=fff)

Sistema multi-clínica para clínicas de estética: **agenda, pacientes, procedimentos, lembretes via
WhatsApp e financeiro com o lucro real de cada atendimento**. Interface em português, mobile-first.

> A dona de clínica sabe quanto faturou, mas raramente sabe quanto **lucrou** em cada atendimento
> depois de insumos, comissão, taxa da maquininha e imposto. Este sistema responde essa pergunta
> automaticamente, sem planilha.

![Financeiro do mês](docs/screenshots/financeiro.png)

| Agenda do dia | Lucro do atendimento, linha a linha | Mobile |
|---|---|---|
| ![Agenda](docs/screenshots/agenda.png) | ![Lucro do atendimento](docs/screenshots/atendimento.png) | <img src="docs/screenshots/mobile-agenda.png" width="220" alt="Agenda no celular"> |

## Funcionalidades

- **Agenda** por profissional, com status (agendado → confirmado → realizado), reagendamento,
  recebimento parcial/sinal e pendências do dia.
- **Pacientes** com histórico, importação por CSV, busca sem acento e **anonimização (LGPD)**.
- **Procedimentos** com ficha de insumos (custo por aplicação) e intervalo de retorno.
- **Lucro por atendimento** = valor − insumos − comissão − taxas − imposto.
- **Lucro do mês** (competência) separado do **dinheiro em caixa**, com custos fixos, compras de insumos e
  pagamento de comissões.
- **Lembretes** de retorno e aniversário com mensagem pronta para o WhatsApp.
- **Papéis**: dona, recepção e profissional, cada um vendo só o que deve.
- **PWA** instalável no celular.

## Destaques técnicos

**Segurança na camada do banco, não só na tela.** Cada requisição roda como o papel `app_usuario` do
Postgres com **Row Level Security** (42 políticas). Mesmo que uma tela tenha um bug, o banco não devolve
dados de outra clínica, e a profissional não lê CPF, contatos nem valores. Ver
[`src/lib/db`](src/lib/db) e [`db/migrations`](db/migrations).

**O passado não muda.** Quando um atendimento vira "realizado", um trigger **congela** os custos do
momento (preço do insumo, % de comissão, alíquota). Reajustes futuros não reescrevem meses fechados. Desfazer
e refazer é idempotente. Regras completas em [`src/lib/financeiro/README.md`](src/lib/financeiro/README.md).

**Dinheiro sem ponto flutuante.** Todos os valores em centavos inteiros, percentuais em basis points e
arredondamento half-up feito só com inteiros, idêntico ao `round(numeric)` do Postgres.

**Rateio de custo fixo pela capacidade.** O aluguel é distribuído pelos minutos de agenda disponíveis
no mês (horário de funcionamento × profissionais), e não pelos minutos já atendidos, que no início do mês
fazia poucos atendimentos parecerem prejuízo.

**Login próprio**: senha com scrypt, sessão em cookie `HttpOnly` com token guardado só como hash, limite
de tentativas por IP e por e-mail.

**Testes em duas camadas**:
- **148 testes unitários** (Vitest) nas regras de negócio puras: lucro, datas, dinheiro, CSV, WhatsApp;
- **testes de banco com pgTAP**: RLS entre clínicas, travas por papel, congelamento de custos, automações
  e lembretes.

A CI no GitHub Actions roda typecheck, lint, Vitest, pgTAP e o build de produção a cada push.

## Arquitetura

```mermaid
flowchart LR
    U[Navegador / PWA] -->|Server Actions| N[Next.js 16<br/>App Router]
    N -->|Kysely + pg<br/>SET ROLE app_usuario| P[(PostgreSQL 17<br/>RLS + triggers)]
    P -->|trigger| C[Custos congelados<br/>e lembretes]
    J[Cron horário] -->|gerar_lembretes| P
    N -->|link wa.me| W[WhatsApp]
```

| Camada | Tecnologia |
|---|---|
| Front-end | Next.js 16 (App Router, Server Components, Server Actions), React 19, Tailwind v4 |
| Back-end | Server Actions + Kysely (SQL tipado), `pg` |
| Banco | PostgreSQL 17: RLS, triggers, funções RPC, migrations em SQL puro |
| Testes | Vitest, pgTAP, verificação ponta a ponta de login por papel |
| Infra | Docker multi-stage (Next standalone, usuário sem root), health check, GitHub Actions |

## Rodando localmente

Pré-requisitos: Node 22+ e Docker.

```bash
npm install
cp .env.example .env.local

npm run db:up      # Postgres 17 + pgTAP em localhost:5432
npm run db:reset   # migrations + dados de demonstração
npm run dev
```

Abra http://localhost:3000 e entre com **demo@estetica.app** / **Demo@1234**.

O seed cria uma clínica fictícia realista: 4 profissionais, recepção, 10 procedimentos e cerca de 6 meses
de atendimentos, com datas relativas a hoje. Outros usuários (mesma senha):

| Usuário | Papel |
|---|---|
| `recepcao@estetica.app` | recepção (não vê o financeiro) |
| `profissional@estetica.app` | profissional (só a própria agenda, sem valores nem contatos) |
| `dona.b@estetica.app` | dona de outra clínica (para testar o isolamento) |

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento |
| `npm test` | testes unitários (Vitest) |
| `npm run test:db` | testes de RLS e regras do banco (pgTAP) |
| `npm run verificar` | typecheck + lint + testes + testes do banco + build |
| `npm run db:reset` | apaga e recria o banco local (migrations + seed) |
| `npm run db:types` | regenera os tipos do Kysely a partir do banco |

## Produção (Docker)

```bash
docker build -t estetica .
docker run -p 3000:3000 -e DATABASE_URL=postgres://usuario:senha@host:5432/estetica estetica
```

A imagem aplica as migrations pendentes ao subir. Deve ficar atrás de um proxy reverso com HTTPS (Caddy,
nginx). `GET /api/health` responde 200 com o banco no ar e 503 sem ele. Variáveis opcionais:
`SEMEAR_DEMO=1` (dados de demonstração), `DATABASE_POOL_MAX`, `COOKIE_SECURE=false` (só sem HTTPS).

## Estrutura

```
src/app/(auth)/     login, cadastro, criar clínica
src/app/(app)/      agenda, pacientes, procedimentos, financeiro, lembretes, configurações
src/lib/db/         pool, comUsuario() (RLS por requisição) e tipos gerados
src/lib/auth/       senha (scrypt), sessão, limite de tentativas
src/lib/financeiro/ cálculo de lucro, capacidade, arredondamento
db/migrations/      esquema + RLS + automações (SQL puro)
db/tests/           testes pgTAP
```

Convenções de desenvolvimento: [docs/CONVENCOES.md](docs/CONVENCOES.md).
