"use server";

import { revalidatePath } from "next/cache";
import { mensagemDeErro, type ResultadoAcao } from "@/lib/acoes";
import { comUsuario } from "@/lib/db";
import { horarioDoFormulario } from "@/lib/financeiro/capacidade";
import { telefoneParaBanco } from "@/lib/whatsapp";
import { exigirDona, lerPercentual } from "../_lib/acesso";

export async function salvarClinica(formData: FormData): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (erro) return erro;

  const campos: Record<string, string> = {};
  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) campos.nome = "Informe o nome da clínica.";
  else if (nome.length > 120) campos.nome = "Nome muito longo.";

  const telefoneTexto = String(formData.get("telefone") ?? "").trim();
  const telefone = telefoneTexto ? telefoneParaBanco(telefoneTexto) : null;
  if (telefoneTexto && !telefone) campos.telefone = "Telefone inválido. Use DDD + número, ex.: (11) 98765-4321.";

  const usarPadrao = formData.get("cor_padrao") === "on";
  const corTexto = String(formData.get("cor_primaria") ?? "").trim();
  const cor = usarPadrao ? null : corTexto;
  if (cor !== null && !/^#[0-9a-fA-F]{6}$/.test(cor)) campos.cor_primaria = "Cor inválida.";

  const aliquota = lerPercentual(formData.get("aliquota"));
  if (aliquota === "invalido") campos.aliquota = "Use um número entre 0 e 100, ex.: 6 ou 4,5.";

  const horario = horarioDoFormulario((c) => {
    const v = formData.get(c);
    return typeof v === "string" ? v : null;
  });
  if (!horario.ok) campos.horario = horario.erro;

  if (Object.keys(campos).length > 0) {
    return { ok: false, erro: "Confira os campos destacados.", campos };
  }

  const horarioJson = horario.ok && horario.horario != null ? JSON.stringify(horario.horario) : null;
  try {
    await comUsuario(ctx.usuario.id, (db) =>
      db
        .updateTable("clinicas")
        .set({
          nome,
          telefone,
          cor_primaria: cor ? cor.toLowerCase() : null,
          aliquota_imposto_bp: aliquota === "invalido" ? 0 : (aliquota ?? 0),
          // jsonb vai como texto JSON (o driver transformaria um array JS em array do Postgres)
          horario_funcionamento: horarioJson,
        })
        .where("id", "=", ctx.clinica.id)
        .execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Dados da clínica salvos." };
}
