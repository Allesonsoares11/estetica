"use server";

// Ações globais do app (FUNDAÇÃO). Ações de módulos ficam em src/app/(app)/<modulo>/actions.ts.

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_CLINICA_ATUAL, getContexto } from "@/lib/contexto";

export async function trocarClinica(formData: FormData) {
  const ctx = await getContexto();
  if (!ctx) redirect("/login");
  const id = String(formData.get("clinica_id") ?? "");
  if (ctx.clinicas.some((c) => c.id === id)) {
    (await cookies()).set(COOKIE_CLINICA_ATUAL, id, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  }
  redirect("/");
}
