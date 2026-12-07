import { diferencaEmDias, type DataISO } from "@/lib/datas";

const pad = (n: number) => n.toString().padStart(2, "0");

function ehBissexto(ano: number) {
  return (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
}

/** Data do aniversário em um ano (29/02 vira 28/02 em anos não bissextos). */
function aniversarioNoAno(nascimento: DataISO, ano: number): DataISO {
  const [, m, d] = nascimento.split("-").map(Number);
  const dia = m === 2 && d === 29 && !ehBissexto(ano) ? 28 : d;
  return `${ano}-${pad(m)}-${pad(dia)}`;
}

/** Dias até o próximo aniversário (0 = hoje). null se não houver data de nascimento. */
export function diasAteAniversario(nascimento: DataISO | null | undefined, hoje: DataISO): number | null {
  if (!nascimento || !/^\d{4}-\d{2}-\d{2}/.test(nascimento)) return null;
  const ano = Number(hoje.slice(0, 4));
  const desteAno = aniversarioNoAno(nascimento.slice(0, 10), ano);
  const dias = diferencaEmDias(hoje, desteAno);
  if (dias >= 0) return dias;
  return diferencaEmDias(hoje, aniversarioNoAno(nascimento.slice(0, 10), ano + 1));
}

/** Idade completa em anos na data `hoje`. */
export function idade(nascimento: DataISO | null | undefined, hoje: DataISO): number | null {
  if (!nascimento || !/^\d{4}-\d{2}-\d{2}/.test(nascimento)) return null;
  const [an, mn, dn] = nascimento.split("-").map(Number);
  const [ah, mh, dh] = hoje.split("-").map(Number);
  let anos = ah - an;
  if (mh < mn || (mh === mn && dh < dn)) anos--;
  return anos;
}

/** Texto amigável para aniversário próximo (até `janela` dias), ou null. */
export function rotuloAniversario(dias: number | null, janela = 7): string | null {
  if (dias == null || dias > janela) return null;
  if (dias === 0) return "Aniversário hoje!";
  if (dias === 1) return "Aniversário amanhã";
  return `Aniversário em ${dias} dias`;
}
