-- =====================================================================
-- 009 — Controle de vendas: clientes, vendas, itens da venda e recebimentos
-- RODE ESTE ARQUIVO se você já tinha rodado o 001 antes.
-- Seguro rodar mais de uma vez.
--
-- clientes      -> CADASTRO (pode editar/arquivar/excluir)
-- vendas        -> HISTÓRICO (só insere; cancelar = estorno)
-- venda_itens   -> HISTÓRICO
-- recebimentos  -> HISTÓRICO (cada pagamento recebido; cancelar = estorno)
-- =====================================================================

create table if not exists clientes (
  id uuid primary key,
  nome text not null,
  documento text default '',
  telefone text default '',
  cidade text default '',
  endereco text default '',
  observacoes text default '',
  ativo boolean not null default true,
  excluido_em timestamptz,
  criado_em timestamptz not null default now()
);

create table if not exists vendas (
  id uuid primary key,
  data date not null,
  cliente_id uuid not null references clientes(id),
  numero text default '',
  forma_pagamento text not null default 'pix',
  vencimento date,
  valor_produtos numeric not null check (valor_produtos >= 0),
  desconto numeric not null default 0 check (desconto >= 0),
  frete numeric not null default 0 check (frete >= 0),
  valor_total numeric not null check (valor_total >= 0),
  custo_total numeric not null default 0,
  observacao text default '',
  substitui_id uuid references vendas(id),
  criado_em timestamptz not null default now()
);

create table if not exists venda_itens (
  id uuid primary key,
  venda_id uuid not null references vendas(id),
  produto_id uuid not null references produtos(id),
  quantidade numeric not null check (quantidade > 0),
  unidade text not null default 'pacote' check (unidade in ('pacote', 'un')),
  unidades_por_pacote numeric,
  quantidade_pacotes numeric not null check (quantidade_pacotes > 0),
  preco_unitario numeric not null check (preco_unitario >= 0),
  valor_total numeric not null,
  custo_unitario numeric not null default 0,
  custo_total numeric not null default 0,
  impostos_pct numeric not null default 0,
  despesas_var_pct numeric not null default 0,
  frete_por_pacote numeric not null default 0,
  criado_em timestamptz not null default now()
);

create table if not exists recebimentos (
  id uuid primary key,
  venda_id uuid not null references vendas(id),
  data date not null,
  valor numeric not null check (valor > 0),
  forma text not null check (forma in ('pix', 'dinheiro', 'cartao_debito', 'cartao_credito', 'boleto', 'transferencia', 'cheque', 'outro')),
  observacao text default '',
  criado_em timestamptz not null default now()
);

create index if not exists idx_vendas_cliente on vendas (cliente_id);
create index if not exists idx_vendas_data on vendas (data);
create index if not exists idx_vendas_substitui on vendas (substitui_id);
create index if not exists idx_venda_itens_venda on venda_itens (venda_id);
create index if not exists idx_venda_itens_produto on venda_itens (produto_id);
create index if not exists idx_recebimentos_venda on recebimentos (venda_id);

-- Movimento de estoque do tipo "venda" (saída de produto acabado)
do $$
declare c text;
begin
  for c in select conname from pg_constraint
    where conrelid = 'movimentos_estoque'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%producao_consumo%'
  loop
    execute format('alter table movimentos_estoque drop constraint %I', c);
  end loop;
end $$;
alter table movimentos_estoque add constraint movimentos_tipo_valido
  check (tipo in ('compra', 'producao_consumo', 'producao_entrada', 'perda', 'ajuste', 'estorno', 'venda'));

-- Gravação em lote passa a aceitar as tabelas novas
create or replace function registrar_lote(lote jsonb) returns void
language plpgsql security invoker
set search_path = public
as $$
declare
  bloco jsonb;
  t text;
  permitidas text[] := array['fornecedores','materias_primas','produtos','configuracoes','compras','compra_itens',
    'fichas_tecnicas','precos_produto','producoes','perdas','movimentos_estoque','estornos','auditoria',
    'clientes','vendas','venda_itens','recebimentos'];
begin
  for bloco in select * from jsonb_array_elements(lote) loop
    t := bloco->>'tabela';
    if not t = any(permitidas) then
      raise exception 'Tabela não permitida: %', t;
    end if;
    execute format(
      'insert into public.%I select * from jsonb_populate_recordset(null::public.%I, $1)', t, t
    ) using bloco->'linhas';
  end loop;
end $$;
revoke all on function registrar_lote(jsonb) from public, anon;
grant execute on function registrar_lote(jsonb) to authenticated;

-- Histórico imutável
do $$
declare t text;
begin
  foreach t in array array['vendas', 'venda_itens', 'recebimentos'] loop
    execute format('drop trigger if exists trg_imutavel on %I', t);
    execute format('create trigger trg_imutavel before update or delete on %I for each row execute function bloquear_alteracao()', t);
  end loop;
end $$;

-- Segurança: só usuários logados
do $$
declare t text;
begin
  foreach t in array array['clientes', 'vendas', 'venda_itens', 'recebimentos'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists ler on %I', t);
    execute format('drop policy if exists inserir on %I', t);
    execute format('create policy ler on %I for select to authenticated using (true)', t);
    execute format('create policy inserir on %I for insert to authenticated with check (true)', t);
  end loop;
  execute 'drop policy if exists alterar on clientes';
  execute 'create policy alterar on clientes for update to authenticated using (true) with check (true)';
  execute 'drop policy if exists excluir on clientes';
  execute 'create policy excluir on clientes for delete to authenticated using (true)';
end $$;
