-- =====================================================================
-- 013 — "revenda" nunca fica nulo
-- Uma versão antiga do site (ainda em cache no navegador) grava produtos sem
-- o campo "revenda"; o lote chegava com null e o banco recusava o cadastro.
-- O gatilho troca null por false (produto fabricado).
-- =====================================================================
create or replace function public.produtos_revenda_padrao() returns trigger
language plpgsql set search_path = public as $$
begin
  new.revenda := coalesce(new.revenda, false);
  return new;
end $$;

drop trigger if exists trg_produtos_revenda_padrao on produtos;
create trigger trg_produtos_revenda_padrao before insert or update on produtos
  for each row execute function public.produtos_revenda_padrao();

revoke all on function public.produtos_revenda_padrao() from anon, public;
