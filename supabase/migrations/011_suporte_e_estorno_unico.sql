-- =====================================================================
-- 011 — Tipo "Suporte / mesinha" e trava contra estorno duplicado
-- =====================================================================

-- Novo tipo de matéria-prima: suporte / mesinha (aquele apoio de pizza).
alter table materias_primas drop constraint if exists materias_tipo_valido;
alter table materias_primas add constraint materias_tipo_valido
  check (tipo in ('papel', 'envelope', 'plastico', 'tinta', 'cola', 'etiqueta', 'suporte', 'caixa', 'outro'));

-- Um mesmo lançamento (compra, venda, produção...) só pode ser cancelado UMA vez.
-- Antes, um toque duplo no botão gravava o cancelamento duas vezes e o estoque
-- era devolvido em dobro. Os dois casos antigos (dezembro/2026) já foram
-- compensados com ajustes; o índice vale para tudo que for gravado daqui em diante.
create unique index if not exists estornos_unico on estornos (entidade, entidade_id)
  where criado_em >= '2026-12-02 17:00:00+00';
