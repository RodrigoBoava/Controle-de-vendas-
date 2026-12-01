-- =====================================================================
-- 005 — Custo, preço de venda e custos adicionais no cadastro do produto
-- RODE ESTE ARQUIVO se você já tinha rodado o 001 antes (01/12/2026).
-- Quem instalar do zero roda só o 001, que já inclui isto.
-- Valores em R$ por pacote.
-- =====================================================================

alter table produtos add column if not exists custo_base numeric;
alter table produtos add column if not exists preco_venda numeric;
alter table produtos add column if not exists custos_adicionais jsonb not null default '[]'::jsonb;
