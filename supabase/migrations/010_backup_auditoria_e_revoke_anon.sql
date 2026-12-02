-- =====================================================================
-- 010 — (02/12/2026) Rastreabilidade zerada a pedido do dono + reforço de segurança
--
-- 1) Cópia de segurança da auditoria antes de zerar. A tabela fica trancada
--    (RLS sem políticas e sem permissões): o site não lê nem altera.
--    Para consultar o histórico antigo: Supabase > Table Editor > auditoria_backup_20261202.
-- 2) A auditoria foi zerada com TRUNCATE pelo painel (o site não consegue apagar:
--    a tabela continua imutável para os usuários).
-- 3) O visitante sem login (anon) perde qualquer permissão nas tabelas.
--    O site só funciona logado, então nada muda para o uso normal.
-- =====================================================================

create table if not exists auditoria_backup_20261202 as select * from auditoria;
alter table auditoria_backup_20261202 enable row level security;
revoke all on table auditoria_backup_20261202 from anon, authenticated;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke all on table public.%I from anon', t);
  end loop;
end $$;
alter default privileges in schema public revoke all on tables from anon;

-- (executado uma vez, manualmente, depois da cópia acima)
-- truncate table auditoria;
