-- =====================================================================
-- 002 — Editar e excluir
-- SÓ PRECISA RODAR SE VOCÊ JÁ TINHA RODADO A VERSÃO ANTERIOR DO 001.
-- (Quem está instalando agora roda apenas o 001, que já inclui isto.)
-- =====================================================================

-- Correção de compra/produção aponta para o registro que ela substitui
alter table compras add column if not exists substitui_id uuid references compras(id);
alter table producoes add column if not exists substitui_id uuid references producoes(id);

-- Cadastros nunca usados podem ser excluídos (as chaves estrangeiras protegem os usados)
do $$
declare t text;
begin
  foreach t in array array['fornecedores','materias_primas','produtos','configuracoes'] loop
    execute format('drop trigger if exists trg_sem_delete on %I', t);
    execute format('drop policy if exists excluir on %I', t);
    execute format('create policy excluir on %I for delete to authenticated using (true)', t);
  end loop;
end $$;
