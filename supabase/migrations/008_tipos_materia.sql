-- =====================================================================
-- 008 — Novos tipos de matéria-prima (envelope, tinta, cola, etiqueta, caixa)
-- e permissão para trocar o tipo entre insumos que NÃO são papel
-- (ex.: "outro" -> "envelope"), mesmo depois de ter compras.
-- Trocar de/para papel continua bloqueado (muda o cálculo de peso/folhas).
-- =====================================================================

do $$
declare c text;
begin
  for c in select conname from pg_constraint
    where conrelid = 'materias_primas'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%tipo%' and pg_get_constraintdef(oid) like '%plastico%'
  loop
    execute format('alter table materias_primas drop constraint %I', c);
  end loop;
end $$;

alter table materias_primas add constraint materias_tipo_valido
  check (tipo in ('papel', 'envelope', 'plastico', 'tinta', 'cola', 'etiqueta', 'caixa', 'outro'));

create or replace function travar_materia_usada() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (select 1 from compra_itens where materia_id = old.id) and
     ((new.tipo is distinct from old.tipo and (new.tipo = 'papel' or old.tipo = 'papel')) or
      new.unidade_base is distinct from old.unidade_base or
      new.largura_cm is distinct from old.largura_cm or new.altura_cm is distinct from old.altura_cm or
      new.gramatura is distinct from old.gramatura or new.folhas_por_tonelada is distinct from old.folhas_por_tonelada or
      new.espessura_mm is distinct from old.espessura_mm or new.diametro_cm is distinct from old.diametro_cm or
      new.unidades_por_pacote is distinct from old.unidades_por_pacote) then
    raise exception 'Matéria-prima já usada em compras: unidade e medidas não podem mudar (nem virar/deixar de ser papel).';
  end if;
  return new;
end $$;
