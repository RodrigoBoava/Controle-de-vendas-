-- =====================================================================
-- 007 — Ajustes de segurança e desempenho apontados pelo Supabase Advisor
-- Seguro rodar mais de uma vez. Não altera dados.
-- =====================================================================

-- Funções com search_path fixo (evita sequestro de nomes por outro schema)
alter function public.travar_materia_usada() set search_path = public;
alter function public.auditoria_usuario() set search_path = public;
alter function public.bloquear_alteracao() set search_path = public;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname = 'registrar_lote'
  loop
    execute format('alter function %s set search_path = public', f);
  end loop;
end $$;

-- Função interna do Supabase (liga RLS em tabelas novas): ninguém de fora precisa chamá-la
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- Índices nas chaves estrangeiras (consultas e exclusões mais rápidas conforme os dados crescem)
create index if not exists idx_compra_itens_compra on compra_itens (compra_id);
create index if not exists idx_compras_fornecedor on compras (fornecedor_id);
create index if not exists idx_compras_substitui on compras (substitui_id);
create index if not exists idx_perdas_materia on perdas (materia_id);
create index if not exists idx_perdas_producao on perdas (producao_id);
create index if not exists idx_perdas_produto on perdas (produto_id);
create index if not exists idx_precos_ficha on precos_produto (ficha_id);
create index if not exists idx_precos_produto on precos_produto (produto_id);
create index if not exists idx_producoes_ficha on producoes (ficha_id);
create index if not exists idx_producoes_substitui on producoes (substitui_id);
