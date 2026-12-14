-- ATHENA - esquema do banco (Supabase / PostgreSQL)
-- Rode este arquivo uma vez no SQL Editor do seu projeto.
--
-- Como o acesso funciona: o RLS (seguranca por linha) fica LIGADO e NAO ha
-- nenhuma politica. Isso significa que as chaves publicas do Supabase (anon e
-- authenticated) nao leem nem gravam nada nestas tabelas. Quem acessa e a edge
-- function "hub", que usa a chave de servico (service role, que ignora o RLS)
-- depois de conferir o codigo de acesso da equipe. Nao crie politicas publicas.

-- Documentos do app. Cada linha e um "documento" identificado por uma chave
-- de texto, por exemplo "ano", "q1", "conteudo:abc123", "midia:xyz789",
-- "estoque:...", "estmov:...", "briefing", "proj". O conteudo fica em JSON.
create table if not exists public.hub_docs (
  key         text primary key,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  updated_by  text
);

-- Historico: antes de cada alteracao ou exclusao, a edge function guarda aqui
-- a versao anterior do documento.
create table if not exists public.hub_history (
  id          bigint generated always as identity primary key,
  key         text,
  data        jsonb,
  updated_at  timestamptz default now(),
  updated_by  text
);
create index if not exists hub_history_key_idx on public.hub_history (key, updated_at desc);

-- RLS ligado, sem politicas.
alter table public.hub_docs    enable row level security;
alter table public.hub_history enable row level security;

-- Garante que as funcoes publicas do Supabase nao tenham permissao direta.
revoke all on public.hub_docs    from anon, authenticated;
revoke all on public.hub_history from anon, authenticated;
revoke all on sequence public.hub_history_id_seq from anon, authenticated;
