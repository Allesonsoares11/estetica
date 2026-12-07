// Exportação dos dados da clínica (somente dona). Usa a sessão da usuária: a RLS garante
// que só saem dados da clínica dela; o filtro por clinica_id garante a clínica ATUAL.
import { sql } from "kysely";
import { jsonObjectFrom } from "kysely/helpers/postgres";
import { getContexto } from "@/lib/contexto";
import { comUsuario, type Banco } from "@/lib/db";
import { hojeSP } from "@/lib/datas";
import {
  ROTULO_CATEGORIA_DESPESA,
  ROTULO_FORMA_PAGAMENTO,
  ROTULO_STATUS_ATENDIMENTO,
  ROTULO_TIPO_RECEBIMENTO,
} from "@/lib/rotulos";
import { formatarTelefone } from "@/lib/whatsapp";
import { centavosCSV, dataCSV, dataHoraCSV, gerarCSV, nomeArquivo, type Celula } from "../csv";

const TABELAS = ["pacientes", "atendimentos", "recebimentos", "despesas"] as const;
type Tabela = (typeof TABELAS)[number];

// Relações viram objetos aninhados ({ nome }) como no JSON exportado; left join implícito:
// o que a RLS esconder (ou não existir) vem nulo.
async function dadosPacientes(db: Banco, clinicaId: string) {
  return db
    .selectFrom("pacientes")
    .select([
      "id",
      "nome",
      "telefone",
      "email",
      "data_nascimento",
      "cpf",
      "observacoes",
      "ativo",
      "consentimento_lgpd_em",
      "created_at",
    ])
    .where("clinica_id", "=", clinicaId)
    .orderBy("created_at")
    .orderBy("id")
    .execute();
}

async function dadosAtendimentos(db: Banco, clinicaId: string) {
  return db
    .selectFrom("atendimentos as a")
    .select((eb) => [
      "a.id",
      "a.inicio",
      "a.fim",
      "a.status",
      "a.valor_fechado_centavos",
      "a.motivo_cancelamento",
      "a.observacoes",
      "a.paciente_id",
      jsonObjectFrom(eb.selectFrom("pacientes as p").select("p.nome").whereRef("p.id", "=", "a.paciente_id")).as(
        "pacientes",
      ),
      jsonObjectFrom(eb.selectFrom("membros as m").select("m.nome").whereRef("m.id", "=", "a.profissional_id")).as(
        "membros",
      ),
      jsonObjectFrom(
        eb.selectFrom("procedimentos as pr").select("pr.nome").whereRef("pr.id", "=", "a.procedimento_id"),
      ).as("procedimentos"),
    ])
    .where("a.clinica_id", "=", clinicaId)
    .orderBy("a.inicio")
    .orderBy("a.id")
    .execute();
}

async function dadosRecebimentos(db: Banco, clinicaId: string) {
  return db
    .selectFrom("recebimentos as r")
    .select((eb) => [
      "r.id",
      "r.recebido_em",
      "r.tipo",
      "r.forma",
      "r.parcelas",
      "r.valor_centavos",
      "r.taxa_valor_centavos",
      "r.observacoes",
      "r.paciente_id",
      "r.atendimento_id",
      jsonObjectFrom(eb.selectFrom("pacientes as p").select("p.nome").whereRef("p.id", "=", "r.paciente_id")).as(
        "pacientes",
      ),
      jsonObjectFrom(
        eb
          .selectFrom("atendimentos as a")
          .select((eb2) => [
            "a.inicio",
            jsonObjectFrom(
              eb2.selectFrom("procedimentos as pr").select("pr.nome").whereRef("pr.id", "=", "a.procedimento_id"),
            ).as("procedimentos"),
          ])
          .whereRef("a.id", "=", "r.atendimento_id"),
      ).as("atendimentos"),
    ])
    .where("r.clinica_id", "=", clinicaId)
    .orderBy("r.recebido_em")
    .orderBy("r.id")
    .execute();
}

async function dadosDespesas(db: Banco, clinicaId: string) {
  return db
    .selectFrom("despesas")
    .select(["id", "competencia", "categoria", "descricao", "valor_centavos", "vencimento", "pago_em", "recorrente"])
    .where("clinica_id", "=", clinicaId)
    .orderBy("competencia")
    .orderBy("id")
    .execute();
}

async function csvDe(tabela: Tabela, db: Banco, clinicaId: string): Promise<string> {
  switch (tabela) {
    case "pacientes": {
      const linhas = await dadosPacientes(db, clinicaId);
      return gerarCSV(
        [
          "id",
          "nome",
          "telefone",
          "email",
          "data_nascimento",
          "cpf",
          "observacoes",
          "ativa",
          "consentimento_lgpd_em",
          "cadastrada_em",
        ],
        linhas.map((p): Celula[] => [
          p.id,
          p.nome,
          p.telefone ? formatarTelefone(p.telefone) : "",
          p.email,
          dataCSV(p.data_nascimento),
          p.cpf,
          p.observacoes,
          p.ativo,
          dataHoraCSV(p.consentimento_lgpd_em),
          dataHoraCSV(p.created_at),
        ]),
      );
    }
    case "atendimentos": {
      const linhas = await dadosAtendimentos(db, clinicaId);
      return gerarCSV(
        [
          "id",
          "inicio",
          "fim",
          "paciente_id",
          "paciente",
          "profissional",
          "procedimento",
          "status",
          "valor_fechado",
          "motivo_cancelamento",
          "observacoes",
        ],
        linhas.map((a): Celula[] => [
          a.id,
          dataHoraCSV(a.inicio),
          dataHoraCSV(a.fim),
          a.paciente_id,
          a.pacientes?.nome,
          a.membros?.nome,
          a.procedimentos?.nome,
          ROTULO_STATUS_ATENDIMENTO[a.status],
          centavosCSV(a.valor_fechado_centavos),
          a.motivo_cancelamento,
          a.observacoes,
        ]),
      );
    }
    case "recebimentos": {
      const linhas = await dadosRecebimentos(db, clinicaId);
      return gerarCSV(
        [
          "id",
          "recebido_em",
          "paciente_id",
          "paciente",
          "atendimento_id",
          "atendimento_data",
          "procedimento",
          "tipo",
          "forma",
          "parcelas",
          "valor",
          "taxa",
          "valor_liquido",
          "observacoes",
        ],
        linhas.map((r): Celula[] => [
          r.id,
          dataCSV(r.recebido_em),
          r.paciente_id,
          r.pacientes?.nome,
          r.atendimento_id,
          dataHoraCSV(r.atendimentos?.inicio),
          r.atendimentos?.procedimentos?.nome,
          ROTULO_TIPO_RECEBIMENTO[r.tipo],
          ROTULO_FORMA_PAGAMENTO[r.forma],
          r.parcelas,
          centavosCSV(r.valor_centavos),
          centavosCSV(r.taxa_valor_centavos),
          centavosCSV(r.valor_centavos - r.taxa_valor_centavos),
          r.observacoes,
        ]),
      );
    }
    case "despesas": {
      const linhas = await dadosDespesas(db, clinicaId);
      return gerarCSV(
        ["id", "competencia", "categoria", "descricao", "valor", "vencimento", "pago_em", "recorrente"],
        linhas.map((d): Celula[] => [
          d.id,
          d.competencia.slice(0, 7).split("-").reverse().join("/"),
          ROTULO_CATEGORIA_DESPESA[d.categoria],
          d.descricao,
          centavosCSV(d.valor_centavos),
          dataCSV(d.vencimento),
          dataCSV(d.pago_em),
          d.recorrente,
        ]),
      );
    }
  }
}

export async function GET(request: Request) {
  const arquivo = new URL(request.url).searchParams.get("arquivo") ?? "";
  const ctx = await getContexto();
  if (!ctx?.clinica) return new Response("Faça login para exportar.", { status: 401 });
  if (ctx.papel !== "dona") return new Response("Somente a dona da clínica pode exportar os dados.", { status: 403 });

  const hoje = hojeSP();
  const clinicaId = ctx.clinica.id;
  const semCache = { "Cache-Control": "no-store" };

  const valido = arquivo === "tudo.json" || (TABELAS as readonly string[]).some((t) => arquivo === `${t}.csv`);
  if (!valido) return new Response("Arquivo não encontrado.", { status: 404 });

  // Exportação fica registrada na auditoria (dados pessoais saindo do sistema — LGPD).
  try {
    await comUsuario(ctx.usuario.id, (db) =>
      sql`select public.registrar_exportacao(${clinicaId}::uuid, ${arquivo})`.execute(db),
    );
  } catch (e) {
    console.error("[configuracoes] erro ao registrar exportação:", e instanceof Error ? e.message : e);
    return new Response("Não foi possível exportar agora. Tente novamente.", { status: 500 });
  }

  try {
    const [base, extensao] = arquivo.split(".");
    if (extensao === "csv" && (TABELAS as readonly string[]).includes(base)) {
      const csv = await comUsuario(ctx.usuario.id, (db) => csvDe(base as Tabela, db, clinicaId));
      return new Response(csv, {
        headers: {
          ...semCache,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${nomeArquivo(base, ctx.clinica.nome, hoje, "csv")}"`,
        },
      });
    }

    if (arquivo === "tudo.json") {
      const [pacientes, atendimentos, recebimentos, despesas] = await comUsuario(ctx.usuario.id, (db) =>
        Promise.all([
          dadosPacientes(db, clinicaId),
          dadosAtendimentos(db, clinicaId),
          dadosRecebimentos(db, clinicaId),
          dadosDespesas(db, clinicaId),
        ]),
      );
      const corpo = {
        clinica: ctx.clinica.nome,
        exportado_em: new Date().toISOString(),
        observacao: "Valores em centavos (ex.: 15000 = R$ 150,00). Datas/horas em UTC (ISO 8601).",
        pacientes,
        atendimentos,
        recebimentos,
        despesas,
      };
      return new Response(JSON.stringify(corpo, null, 2), {
        headers: {
          ...semCache,
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${nomeArquivo("dados", ctx.clinica.nome, hoje, "json")}"`,
        },
      });
    }
  } catch (e) {
    console.error("[configuracoes] erro ao exportar:", e);
    return new Response("Não foi possível exportar agora. Tente novamente.", { status: 500 });
  }

  return new Response("Arquivo não encontrado.", { status: 404 });
}
