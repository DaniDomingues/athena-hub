// ATHENA - edge function "hub" (Supabase, Deno)
//
// O que ela faz: e a unica porta de entrada para o banco. O navegador nunca
// fala direto com as tabelas; ele chama esta funcao, que confere o codigo de
// acesso e so entao le ou grava na tabela hub_docs.
//
// Variaveis de ambiente (defina no painel do Supabase ou com `supabase secrets set`):
//   HUB_ACCESS_KEY   (obrigatoria) codigo da equipe. Quem souber entra e edita.
//   HUB_AGENT_KEY    (opcional)    chave de SOMENTE LEITURA, para integracoes.
//   HUB_ALLOWED_ORIGIN (opcional)  endereco do seu site (ex.: https://meusite.exemplo)
//                                  para restringir o CORS. Se vazio, aceita qualquer origem.
// O Supabase ja fornece SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY dentro da funcao;
// nao escreva esses valores no codigo.
//
// Rotas (sempre sob /functions/v1/hub):
//   GET    /status  -> { configured } diz se HUB_ACCESS_KEY foi definida (sem autenticacao)
//   GET    /check   -> confere o codigo
//   GET    /docs    -> lista documentos (opcional ?prefix=conteudo:)
//   PUT    /docs    -> cria/atualiza { key, data } (guarda a versao antiga no historico)
//   DELETE /docs    -> apaga { key } (guarda a versao antiga no historico)

import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

const ACCESS_KEY = Deno.env.get("HUB_ACCESS_KEY") ?? "";
const AGENT_KEY = Deno.env.get("HUB_AGENT_KEY") ?? "";
const ORIGIN = Deno.env.get("HUB_ALLOWED_ORIGIN") || "*";

const CORS = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers":
    "content-type, x-hub-code, x-agent-key, x-hub-user, authorization, apikey",
  "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE, OPTIONS",
};

const json = (o: unknown, s = 200) =>
  new Response(JSON.stringify(o), {
    status: s,
    headers: { ...CORS, "content-type": "application/json" },
  });

// Resumo SHA-256 do texto, usado para comparar chaves sem expor o valor.
async function sha(t: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// Compara dois textos de tamanho fixo em tempo constante.
function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function confere(informada: string | null, esperada: string) {
  if (!informada || !esperada) return false;
  return iguais(await sha(informada), await sha(esperada));
}

// Limite simples de tentativas erradas por IP (fica na memoria da instancia).
// TODO: para uso publico, considere um limite persistente (tabela ou servico externo).
const falhas = new Map<string, { n: number; t: number }>();
const JANELA = 600000; // 10 minutos
function bloqueado(ip: string) {
  const f = falhas.get(ip);
  return !!f && f.n >= 10 && Date.now() - f.t < JANELA;
}
function registraFalha(ip: string) {
  const f = falhas.get(ip);
  if (!f || Date.now() - f.t > JANELA) falhas.set(ip, { n: 1, t: Date.now() });
  else { f.n++; f.t = Date.now(); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/functions\/v1\/hub/, "").replace(/^\/hub/, "") || "/";
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "?";

  try {
    // Sem rota de "criar codigo": o codigo vem da variavel HUB_ACCESS_KEY.
    if (path === "/status") return json({ configured: !!ACCESS_KEY });
    if (!ACCESS_KEY) return json({ error: "nao configurado: defina HUB_ACCESS_KEY" }, 428);
    if (bloqueado(ip)) return json({ error: "muitas tentativas" }, 429);

    // Quem esta chamando: "team" (le e grava) ou "agent" (so le).
    let role = "";
    if (await confere(req.headers.get("x-hub-code"), ACCESS_KEY)) role = "team";
    else if (AGENT_KEY && await confere(req.headers.get("x-agent-key"), AGENT_KEY)) role = "agent";
    if (!role) { registraFalha(ip); return json({ error: "acesso negado" }, 401); }

    // Nome mostrado no historico. O navegador envia codificado (encodeURIComponent).
    let quem = role;
    const nome = req.headers.get("x-hub-user");
    if (nome) { try { quem = decodeURIComponent(nome); } catch { quem = nome; } }
    quem = quem.slice(0, 40);

    if (path === "/check") return json({ ok: true, role });

    if (path === "/docs" && req.method === "GET") {
      const prefix = url.searchParams.get("prefix");
      let q = db.from("hub_docs").select("key,data,updated_at,updated_by");
      if (prefix) q = q.like("key", prefix.replace(/[%_]/g, "") + "%");
      const { data, error } = await q.limit(2000);
      if (error) throw error;
      return json({ docs: data });
    }

    // Daqui para baixo so quem tem o codigo da equipe.
    if (role !== "team") return json({ error: "a chave de leitura nao permite alterar" }, 403);

    if (path === "/docs" && req.method === "PUT") {
      const { key, data } = await req.json();
      if (typeof key !== "string" || !/^[a-z0-9:_-]{1,80}$/i.test(key)) return json({ error: "chave invalida" }, 400);
      if (JSON.stringify(data ?? null).length > 200000) return json({ error: "muito grande" }, 413);
      // Guarda a versao anterior no historico antes de sobrescrever.
      const { data: antigo } = await db.from("hub_docs").select("data").eq("key", key).maybeSingle();
      if (antigo) await db.from("hub_history").insert({ key, data: antigo.data, updated_by: quem });
      const { error } = await db.from("hub_docs").upsert({ key, data, updated_at: new Date().toISOString(), updated_by: quem });
      if (error) throw error;
      return json({ ok: true });
    }

    if (path === "/docs" && req.method === "DELETE") {
      const { key } = await req.json();
      if (typeof key !== "string" || !/^[a-z0-9:_-]{1,80}$/i.test(key)) return json({ error: "chave invalida" }, 400);
      const { data: antigo } = await db.from("hub_docs").select("data").eq("key", key).maybeSingle();
      if (antigo) await db.from("hub_history").insert({ key, data: antigo.data, updated_by: quem + " (apagou)" });
      await db.from("hub_docs").delete().eq("key", key);
      return json({ ok: true });
    }

    return json({ error: "nao encontrado" }, 404);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
