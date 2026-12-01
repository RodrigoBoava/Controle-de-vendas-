-- =====================================================================
-- 004 — Papel em discos e em pacotes
-- RODE ESTE ARQUIVO se você já tinha rodado o 001 antes (hoje, 01/12/2026).
-- Quem instalar do zero roda só o 001, que já inclui isto.
-- =====================================================================

alter table materias_primas add column if not exists espessura_mm numeric;
alter table materias_primas add column if not exists folhas_por_tonelada numeric;
alter table materias_primas add column if not exists diametro_cm numeric;
alter table materias_primas add column if not exists pacotes_por_tonelada numeric;
alter table materias_primas add column if not exists unidades_por_pacote numeric;

-- Regra do papel: folhas/discos por tonelada OU (gramatura + medidas)
do $$
declare c text;
begin
  for c in select conname from pg_constraint
    where conrelid = 'materias_primas'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%gramatura%'
  loop
    execute format('alter table materias_primas drop constraint %I', c);
  end loop;
end $$;
alter table materias_primas add constraint materias_papel_medidas
  check (tipo <> 'papel' or coalesce(folhas_por_tonelada, 0) > 0 or
    (coalesce(gramatura, 0) > 0 and (coalesce(diametro_cm, 0) > 0 or (coalesce(largura_cm, 0) > 0 and coalesce(altura_cm, 0) > 0))));

alter table compra_itens add column if not exists frete_valor numeric not null default 0;
alter table compra_itens add column if not exists frete_forma text not null default 'total';
alter table compra_itens add column if not exists frete_item numeric not null default 0;
alter table compra_itens add column if not exists ipi_valor numeric not null default 0;
alter table compra_itens add column if not exists ipi_forma text not null default '%';
alter table compra_itens add column if not exists ipi_item numeric not null default 0;

create or replace function travar_materia_usada() returns trigger
language plpgsql as $$
begin
  if exists (select 1 from compra_itens where materia_id = old.id) and
     (new.tipo is distinct from old.tipo or new.unidade_base is distinct from old.unidade_base or
      new.largura_cm is distinct from old.largura_cm or new.altura_cm is distinct from old.altura_cm or
      new.gramatura is distinct from old.gramatura or new.folhas_por_tonelada is distinct from old.folhas_por_tonelada or
      new.espessura_mm is distinct from old.espessura_mm or new.diametro_cm is distinct from old.diametro_cm or
      new.unidades_por_pacote is distinct from old.unidades_por_pacote) then
    raise exception 'Matéria-prima já usada em compras: tipo, unidade e medidas não podem mudar.';
  end if;
  return new;
end $$;
