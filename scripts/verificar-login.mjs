// Verificação ponta a ponta do login demo, da RLS e das telas por papel.
// Uso: com o banco no ar (npm run db:up && npm run db:reset) e, opcionalmente, o app rodando:
//   node --env-file=.env.local scripts/verificar-login.mjs [http://localhost:3000]
//
// Parte 1 (só banco): as mesmas consultas que o app faz, como app_usuario + app.user_id.
// Parte 2 (com a URL do app): login de verdade pelo formulário (server action sem JS, como um
// navegador com JavaScript desligado), telas de cada papel, isolamento entre clínicas e o
// limite de tentativas de login.
import pg from "pg";

const APP = process.argv[2]?.replace(/\/$/, "");
if (!process.env.DATABASE_URL) {
  console.error("Defina DATABASE_URL (veja .env.example).");
  process.exit(1);
}

let falhas = 0;
function checar(cond, msg) {
  console.log(`${cond ? "OK  " : "FALHA"} ${msg}`);
  if (!cond) falhas++;
}

const banco = new pg.Client({ connectionString: process.env.DATABASE_URL });
await banco.connect();

async function idDe(email) {
  const { rows } = await banco.query("select id from public.usuarios where email = $1", [email]);
  if (!rows[0]) throw new Error(`usuária ${email} não existe (rode npm run db:reset)`);
  return rows[0].id;
}

/** Roda `sql` como a usuária (mesmo mecanismo de src/lib/db comUsuario) e devolve as linhas. */
async function como(email, sql, params = []) {
  const id = await idDe(email);
  await banco.query("begin");
  try {
    await banco.query("select set_config('role', 'app_usuario', true), set_config('app.user_id', $1, true)", [id]);
    return (await banco.query(sql, params)).rows;
  } finally {
    await banco.query("rollback");
  }
}

const contar = async (email, tabela) => Number((await como(email, `select count(*) as n from public.${tabela}`))[0].n);

// ---------------------------------------------------------------------------
// Parte 1: RLS no banco
// ---------------------------------------------------------------------------
const totalAtendimentos = await contar("demo@estetica.app", "atendimentos");
checar(
  (await contar("demo@estetica.app", "pacientes")) === 120,
  "dona lê as 120 pacientes da Clínica Demo (nenhuma da B)",
);
checar((await contar("demo@estetica.app", "despesas")) === 48, "dona lê 48 despesas (8 fixas × 6 meses)");
checar(totalAtendimentos > 300, `dona lê todos os atendimentos (${totalAtendimentos})`);

checar((await contar("recepcao@estetica.app", "despesas")) === 0, "recepção não lê despesas");
checar((await contar("recepcao@estetica.app", "recebimentos")) > 0, "recepção lê recebimentos");

checar((await contar("profissional@estetica.app", "recebimentos")) === 0, "profissional não lê recebimentos");
checar(
  (await contar("profissional@estetica.app", "pacientes")) === 0,
  "profissional não lê a tabela pacientes (CPF/contatos)",
);
checar(
  (await contar("profissional@estetica.app", "atendimentos")) === 0,
  "profissional não lê a tabela atendimentos (valores)",
);
const atdProf = await contar("profissional@estetica.app", "agenda_itens");
checar(atdProf > 0 && atdProf < totalAtendimentos, `profissional lê só a própria agenda (${atdProf} atendimentos)`);
checar(
  (
    await como(
      "profissional@estetica.app",
      "select 1 from public.agenda_itens where valor_fechado_centavos is not null",
    )
  ).length === 0,
  "profissional não recebe valores na agenda",
);
checar(
  (
    await como(
      "profissional@estetica.app",
      "select 1 from public.pacientes_lista where telefone is not null or email is not null",
    )
  ).length === 0,
  "profissional não recebe telefone/e-mail na lista de pacientes",
);

checar((await contar("dona.b@estetica.app", "pacientes")) === 2, "dona da Clínica B lê só os 2 pacientes dela");
checar((await contar("dona.b@estetica.app", "agenda_itens")) === 1, "dona da Clínica B lê só o atendimento dela");

// ---------------------------------------------------------------------------
// Parte 2: app no ar (login pelo formulário e telas)
// ---------------------------------------------------------------------------
/** Campos ocultos do formulário de login (ids da server action gerados pelo React). */
function camposOcultos(html) {
  const campos = [];
  for (const m of html.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const nome = m[0].match(/name="([^"]*)"/)?.[1];
    const valor = m[0].match(/value="([^"]*)"/)?.[1] ?? "";
    if (nome) campos.push([nome, valor.replaceAll("&quot;", '"').replaceAll("&amp;", "&")]);
  }
  return campos;
}

async function entrar(email, senha = "Demo@1234") {
  const pagina = await fetch(`${APP}/login`);
  const form = new FormData();
  for (const [nome, valor] of camposOcultos(await pagina.text())) form.append(nome, valor);
  form.set("email", email);
  form.set("senha", senha);
  const r = await fetch(`${APP}/login`, { method: "POST", body: form, redirect: "manual" });
  const cookie = r.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .find((c) => c.startsWith("sessao=") && c.length > "sessao=".length);
  return { status: r.status, cookie, html: r.status === 200 ? await r.text() : "" };
}

async function abrir(caminho, cookie) {
  const r = await fetch(`${APP}${caminho}`, { headers: cookie ? { cookie } : {}, redirect: "manual" });
  return { status: r.status, local: r.headers.get("location") ?? "", html: await r.text() };
}

const PAGINAS = [
  "/",
  "/agenda",
  "/pacientes",
  "/procedimentos",
  "/financeiro",
  "/financeiro/compras-e-comissoes",
  "/lembretes",
  "/configuracoes",
];
const ERRO_NA_TELA = "Não foi possível carregar esta página";
// Com streaming (loading.tsx) um redirect pode vir como 200 + NEXT_REDIRECT no payload.
const redirecionou = (p) => (p.status >= 300 && p.status < 400) || p.html.includes("NEXT_REDIRECT");

if (APP) {
  const semLogin = await abrir("/agenda");
  checar(
    semLogin.status >= 300 && semLogin.status < 400 && semLogin.local.includes("/login"),
    `sem login, /agenda redireciona para /login (${semLogin.status})`,
  );
  const health = await fetch(`${APP}/api/health`);
  checar(health.ok && (await health.json()).banco === "ok", `/api/health responde com o banco ok (${health.status})`);

  const errada = await entrar("demo@estetica.app", "SenhaErrada1");
  checar(!errada.cookie && errada.html.includes("E-mail ou senha incorretos"), "senha errada não cria sessão");

  const sessoes = {};
  for (const email of [
    "demo@estetica.app",
    "recepcao@estetica.app",
    "profissional@estetica.app",
    "dona.b@estetica.app",
  ]) {
    const r = await entrar(email);
    checar(r.status === 303 && Boolean(r.cookie), `login pelo formulário: ${email} (${r.status})`);
    sessoes[email] = r.cookie;
  }

  // dona: tudo abre, com os dados do seed
  const dona = sessoes["demo@estetica.app"];
  for (const caminho of PAGINAS) {
    const p = await abrir(caminho, dona);
    checar(
      p.status === 200 && !redirecionou(p) && !p.html.includes(ERRO_NA_TELA),
      `dona abre ${caminho} (${p.status})`,
    );
  }
  const inicio = await abrir("/", dona);
  checar(
    inicio.html.includes("Clínica Demo") && inicio.html.includes('href="/financeiro"'),
    "dona vê a Clínica Demo e o menu Financeiro",
  );
  checar((await abrir("/pacientes", dona)).html.includes("Ana Souza"), "dona vê as pacientes do seed");
  checar(redirecionou(await abrir("/login", dona)), "logada, /login leva ao início");

  // recepção: sem financeiro
  const recepcao = sessoes["recepcao@estetica.app"];
  for (const caminho of PAGINAS.filter((c) => !c.startsWith("/financeiro"))) {
    const p = await abrir(caminho, recepcao);
    checar(p.status === 200 && !p.html.includes(ERRO_NA_TELA), `recepção abre ${caminho} (${p.status})`);
  }
  checar(!(await abrir("/", recepcao)).html.includes('href="/financeiro"'), "recepção não vê o menu Financeiro");
  for (const caminho of ["/financeiro", "/financeiro/compras-e-comissoes"]) {
    const p = await abrir(caminho, recepcao);
    checar(redirecionou(p) && !p.html.includes("Lucro"), `recepção em ${caminho} é redirecionada sem ver o conteúdo`);
  }

  // profissional: sem CPF/telefone/valores
  const prof = sessoes["profissional@estetica.app"];
  const TELEFONE = /\(11\) 9\d{4}-\d{4}/;
  for (const caminho of ["/", "/agenda", "/pacientes", "/procedimentos", "/lembretes", "/configuracoes"]) {
    const p = await abrir(caminho, prof);
    checar(p.status === 200 && !p.html.includes(ERRO_NA_TELA), `profissional abre ${caminho} (${p.status})`);
    checar(
      !TELEFONE.test(p.html) && !/R\$\s?\d/.test(p.html),
      `profissional não vê telefone nem valores em ${caminho}`,
    );
  }
  const fichaProf = await abrir("/pacientes/c0000000-0000-0000-0000-000000000001", prof);
  checar(
    fichaProf.status === 200 && !TELEFONE.test(fichaProf.html) && !fichaProf.html.includes("@exemplo.com"),
    "profissional abre a ficha da paciente sem telefone/e-mail",
  );
  checar(redirecionou(await abrir("/financeiro", prof)), "profissional em /financeiro é redirecionada");

  // isolamento: dona da Clínica B
  const donaB = sessoes["dona.b@estetica.app"];
  const pacB = await abrir("/pacientes", donaB);
  checar(
    pacB.html.includes("Paciente da Clínica B") && !pacB.html.includes("Ana Souza"),
    "dona B vê só as pacientes da Clínica B",
  );
  const fichaA = await abrir("/pacientes/c0000000-0000-0000-0000-000000000001", donaB);
  checar(!fichaA.html.includes("Ana Souza"), `dona B não abre a ficha de paciente da Clínica Demo (${fichaA.status})`);
  const finB = await abrir("/financeiro", donaB);
  checar(finB.status === 200 && finB.html.includes("Clínica Teste B"), "dona B abre o próprio financeiro");

  // limite de tentativas (e-mail inexistente, para não travar as contas demo)
  const alvo = `limite-${Date.now()}@teste.local`;
  let bloqueou = false;
  for (let i = 0; i < 6; i++) bloqueou = (await entrar(alvo, "errada")).html.includes("Muitas tentativas");
  checar(bloqueou, "6ª tentativa errada seguida é bloqueada");
  await banco.query("delete from public.tentativas_login where email = $1", [alvo]);
}

await banco.end();
console.log(falhas ? `\n${falhas} verificação(ões) falharam` : "\nTudo certo!");
process.exit(falhas ? 1 : 0);
