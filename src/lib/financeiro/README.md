# Financeiro — definições e regras de cálculo

Código: `lucro.ts` (cálculos puros), `capacidade.ts` (horário de funcionamento e capacidade),
`arredondamento.ts`, `meses.ts`, `despesas.ts` (validação) e `dados.ts` (consultas, server-only).
Testes: `*.test.ts` nesta pasta e `db/tests/congelamento.test.sql`.

## Princípios

- **Tudo em centavos inteiros.** Percentuais em basis points (1% = 100 bp).
- **Arredondamento half-up** (meio centavo vai para longe do zero), feito só com inteiros
  (`dividirHalfUp`). É o mesmo critério do `round(numeric)` do Postgres.
- **Mês** = fuso `America/Sao_Paulo`. Um atendimento pertence ao mês da data local do seu `inicio`.
- **O passado não muda.** Os custos de um atendimento são GRAVADOS (congelados) quando ele vira
  "realizado": insumos (custo unitário do dia), comissão (percentual do dia) e imposto (alíquota do
  dia, custo do tipo `imposto`). Mudar depois o preço de um insumo, a comissão ou a alíquota não
  altera meses passados. O app só lê `custos_atendimento` e `recebimentos.taxa_valor_centavos`.
- Tudo é lido como a usuária logada (`comUsuario`, papel `app_usuario` com RLS): `custos_atendimento`,
  `despesas` e `saidas_caixa` só devolvem linhas para a dona. Só a dona acessa `/financeiro` e vê
  números no painel. Os helpers de `dados.ts` recebem a conexão (`db`) da transação da página.

## Congelamento (banco — `tg_atendimento_automacoes`)

| Evento | O que acontece |
|---|---|
| vira realizado | grava linhas automáticas (`automatico = true`): insumos, comissão e imposto, com `percentual_bp`/custo unitário do momento; cria o lembrete de retorno (ou reativa o que ficou ignorado) |
| dona edita o valor de um realizado | recalcula **só** comissão e imposto, com os percentuais congelados (insumos não mudam) |
| desfaz (realizado → confirmado) | remove as linhas automáticas e ignora o retorno pendente |
| refaz | grava de novo com os valores do novo momento (sem duplicar) e reativa o retorno |

Linhas manuais (`taxa`, `outro`) nunca são tocadas pela automação.

## Lucro do atendimento (número principal)

`Lucro do atendimento (antes dos custos fixos) = valor_fechado − insumos − comissão − taxas − imposto − outros`

- Taxas = Σ `taxa_valor_centavos` de todos os recebimentos ligados + custos manuais do tipo `taxa`.
- Se ainda falta receber, só a taxa do que já entrou é conhecida (`taxaParcial = true`).
- É este número que aparece no detalhe do atendimento, na lista do mês e nos rankings.

### Parte dos custos fixos (estimativa, informação secundária)

Antes o rateio era pelos minutos atendidos: no começo do mês, poucos atendimentos carregavam todo o
aluguel e pareciam dar prejuízo enorme. Agora o rateio é pela **capacidade**:

- Capacidade do mês = Σ minutos abertos de cada dia do mês (horário de funcionamento em
  Configurações › Clínica) × nº de profissionais ativas (dona e profissionais; recepção não conta).
- `Parte dos custos fixos do atendimento = custos fixos do mês ÷ capacidade em minutos × duração`.
- Aparece como "Parte dos custos fixos: R$ X — estimativa". Sem horário configurado não aparece
  (a tela convida a configurar). Também mostramos o custo da hora de agenda e a ocupação.
- A estimativa **não** entra no lucro do mês (os fixos são descontados uma vez, exatos).

## Lucro do mês (competência)

Base: atendimentos `realizado` cujo início cai no mês.

| Item | Definição |
|---|---|
| Faturamento | Σ `valor_fechado_centavos` |
| Insumos / Comissões / Imposto / Outros | Σ `custos_atendimento` por tipo (gravados) |
| Taxas | como acima |
| Lucro antes dos fixos | faturamento − custos diretos (= soma dos lucros dos atendimentos) |
| Custos fixos | Σ `despesas` com `competencia` no mês (pagas ou não) |
| **Lucro do mês** | lucro antes dos fixos − custos fixos (exato, não é estimativa) |

## Caixa: dinheiro que entrou e saiu no mês

| Item | Definição |
|---|---|
| Entradas | Σ `recebimentos.valor_centavos` com `recebido_em` no mês (inclui sinais e vendas avulsas) |
| Taxas | Σ `taxa_valor_centavos` desses recebimentos |
| Líquido | entradas − taxas |
| Saídas | contas pagas (`despesas.pago_em` no mês) + compras de insumo + comissões pagas + outras saídas (`saidas_caixa.data_pagamento` no mês) |
| **Sobrou no caixa** | líquido − saídas |

### Plano A: compras de insumos e pagamento de comissões (`saidas_caixa`)

O lucro já desconta, em cada atendimento, o insumo usado e a comissão gerada (`custos_atendimento`).
Por isso a compra de insumos e o pagamento das comissões são lançados em **/financeiro/compras-e-comissoes**
(tabela `saidas_caixa`, tipos `compra_insumo | pagamento_comissao | outro_nao_lucro`, só a dona,
auditada) e mexem **somente no caixa**. Lançá-los como despesa contaria duas vezes.

- Aba "Comissões": por profissional, comissão **gerada** no mês (custos tipo `comissao` dos
  atendimentos realizados no mês), **já paga** no mês (pagamentos registrados) e **saldo a pagar**
  (`resumirComissoes`), com o botão "Registrar pagamento".
- Compra de insumo pode, opcionalmente, atualizar o custo unitário do insumo (valor ÷ quantidade) —
  vale só para os próximos atendimentos (os realizados ficam congelados).
- Imposto continua fora do caixa até ser pago; se a clínica tem alíquota configurada, não lance o
  imposto também como despesa (a tela de despesas avisa).

## "Ainda vão te pagar" (conceito único)

Para cada atendimento **realizado**: `max(0, valor_fechado − Σ recebimentos ligados)` (bruto).
Pagamento a mais de um atendimento não abate dívida de outro (e o banco hoje nem aceita receber
acima do que falta).

- **Total** = todos os atendimentos realizados, de qualquer mês. **Deste mês** = só os realizados no
  mês escolhido. Início e Financeiro usam a MESMA função (`carregarAReceber`) e mostram os dois,
  rotulados ("Ainda vão te pagar (total)" e "Deste mês: R$ X").
- Atendimentos futuros (agendado/confirmado) não entram, mesmo com sinal: o sinal aparece no caixa.

## Despesas recorrentes

"Lançar recorrentes do mês" chama a RPC `lancar_despesas_recorrentes`: copia as despesas com
`recorrente = true` do mês anterior (vencimento + 1 mês, limitado ao último dia; sem pagamento),
pulando as que já existem no mês com a mesma categoria e descrição (ignorando maiúsculas, acentos e
espaços extras). Cada cópia guarda `origem_id`; o índice único `(clinica, competência, origem_id)`
com `ON CONFLICT DO NOTHING` impede duplicar com cliques concorrentes.

## Gráfico dos últimos 6 meses

Para cada mês: faturamento, lucro do mês e "sobrou no caixa", em três gráficos com a mesma escala,
mais uma tabela com os mesmos números.
