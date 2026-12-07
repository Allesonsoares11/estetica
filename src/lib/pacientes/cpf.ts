/** CPF: gravado só com dígitos (11). Opcional no cadastro, mas se preenchido precisa ser válido. */

function apenasDigitos(texto: string | null | undefined): string {
  return (texto ?? "").replace(/\D/g, "");
}

/** Valida os dígitos verificadores de um CPF (aceita com ou sem máscara). */
export function validarCPF(cpf: string | null | undefined): boolean {
  const d = apenasDigitos(cpf);
  if (d.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(d)) return false; // 000.000.000-00, 111..., etc.

  const digito = (base: string, pesoInicial: number) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (pesoInicial - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };

  const d1 = digito(d.slice(0, 9), 10);
  const d2 = digito(d.slice(0, 10), 11);
  return d1 === Number(d[9]) && d2 === Number(d[10]);
}

/** CPF para o banco: só dígitos, ou null se vazio. Não valida (use validarCPF antes). */
export function cpfParaBanco(cpf: string | null | undefined): string | null {
  const d = apenasDigitos(cpf);
  return d === "" ? null : d;
}

/** "12345678909" -> "123.456.789-09". Devolve o texto original se não tiver 11 dígitos. */
export function formatarCPF(cpf: string | null | undefined): string {
  const d = apenasDigitos(cpf);
  if (d.length !== 11) return cpf ?? "";
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** Máscara progressiva enquanto digita: "1234567" -> "123.456.7". */
export function mascaraCPF(texto: string): string {
  const d = apenasDigitos(texto).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}
