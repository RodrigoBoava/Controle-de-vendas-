-- =====================================================================
-- 012 — Produto de revenda
-- Itens comprados prontos e revendidos (envelope, mesinha) não passam pela
-- Produção: na venda, a baixa sai direto da matéria-prima da ficha técnica.
-- =====================================================================
alter table produtos add column if not exists revenda boolean not null default false;
