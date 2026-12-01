-- =====================================================================
-- 006 — Excluir cadastros já usados (ficam ocultos, o histórico continua)
-- RODE ESTE ARQUIVO se você já tinha rodado o 001 antes (01/12/2026).
-- =====================================================================

alter table fornecedores add column if not exists excluido_em timestamptz;
alter table materias_primas add column if not exists excluido_em timestamptz;
alter table produtos add column if not exists excluido_em timestamptz;
