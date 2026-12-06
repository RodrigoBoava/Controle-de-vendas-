-- =====================================================================
-- Controle de Vendas — Fase 1 (núcleo operacional e de custos)
-- Rode este arquivo inteiro no Supabase: SQL Editor -> New query -> Run
-- =====================================================================

-- ------------------------------------------------------------ CADASTROS
create table if not exists fornecedores (
  id uuid primary key,
  nome text not null,
  documento text default '',
  telefone text default '',
  cidade text default '',
  observacoes text default '',
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table if not exists materias_primas (
  id uuid primary key,
  nome text not null,
  tipo text not null check (tipo in ('papel', 'envelope', 'plastico', 'tinta', 'cola', 'etiqueta', 'suporte', 'caixa', 'outro')),
  unidade_base text not null,
  largura_cm numeric,
  altura_cm numeric,
  diametro_cm numeric,
  espessura_mm numeric,
  pacotes_por_tonelada numeric,
  unidades_por_pacote numeric,
  folhas_por_tonelada numeric,
  gramatura numeric,
  estoque_minimo numeric default 0,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  check (tipo <> 'papel' or coalesce(folhas_por_tonelada, 0) > 0 or
    (coalesce(gramatura, 0) > 0 and (coalesce(diametro_cm, 0) > 0 or (coalesce(largura_cm, 0) > 0 and coalesce(altura_cm, 0) > 0))))
);

create table if not exists produtos (
  id uuid primary key,
  nome text not null,
  codigo text default '',
  categoria text default '',
  impostos_pct numeric not null default 0,
  despesas_var_pct numeric not null default 0,
  frete_por_pacote numeric not null default 0,
  margem_minima_pct numeric,
  margem_critica_pct numeric,
  margem_alvo_pct numeric,
  custo_base numeric,
  preco_venda numeric,
  custos_adicionais jsonb not null default '[]'::jsonb,
  revenda boolean not null default false,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table if not exists configuracoes (
  id uuid primary key,
  chave text unique not null,
  valor jsonb,
  criado_em timestamptz not null default now()
);

-- ------------------------------------------------------------ HISTÓRICO
create table if not exists compras (
  id uuid primary key,
  fornecedor_id uuid not null references fornecedores(id),
  data date not null,
  numero_nf text default '',
  frete numeric not null default 0,
  outras_despesas numeric not null default 0,
  desconto numeric not null default 0,
  metodo_rateio text not null default 'valor' check (metodo_rateio in ('valor', 'peso')),
  valor_mercadoria numeric not null,
  valor_total numeric not null,
  observacao text default '',
  substitui_id uuid references compras(id),
  criado_em timestamptz not null default now()
);

create table if not exists compra_itens (
  id uuid primary key,
  compra_id uuid not null references compras(id),
  materia_id uuid not null references materias_primas(id),
  quantidade numeric not null check (quantidade > 0),
  unidade text not null,
  fator numeric not null default 1,
  preco_unitario numeric not null,
  quantidade_base numeric not null,
  peso_kg numeric,
  valor_mercadoria numeric not null,
  frete_valor numeric not null default 0,
  frete_forma text not null default 'total',
  frete_item numeric not null default 0,
  ipi_valor numeric not null default 0,
  ipi_forma text not null default '%',
  ipi_item numeric not null default 0,
  rateio_frete numeric not null default 0,
  rateio_outras numeric not null default 0,
  rateio_desconto numeric not null default 0,
  custo_total numeric not null,
  custo_unitario_base numeric not null,
  custo_por_kg numeric,
  criado_em timestamptz not null default now()
);

create table if not exists fichas_tecnicas (
  id uuid primary key,
  produto_id uuid not null references produtos(id),
  versao int not null,
  unidades_por_pacote numeric not null check (unidades_por_pacote > 0),
  itens jsonb not null,
  observacao text default '',
  criado_em timestamptz not null default now(),
  unique (produto_id, versao)
);

create table if not exists precos_produto (
  id uuid primary key,
  produto_id uuid not null references produtos(id),
  preco numeric not null check (preco > 0),
  data date not null,
  custo_referencia numeric not null,
  ficha_id uuid references fichas_tecnicas(id),
  motivo text default '',
  criado_em timestamptz not null default now()
);

create table if not exists producoes (
  id uuid primary key,
  data date not null,
  produto_id uuid not null references produtos(id),
  ficha_id uuid not null references fichas_tecnicas(id),
  ficha_versao int not null,
  pacotes numeric not null check (pacotes > 0),
  pacotes_refugados numeric not null default 0,
  pacotes_bons numeric not null,
  custo_por_pacote_previsto numeric not null,
  custo_materiais numeric not null,
  custo_desperdicio_previsto numeric not null,
  custo_adicionais numeric not null,
  custo_perdas_extras numeric not null default 0,
  custo_total numeric not null,
  custo_por_pacote_real numeric,
  detalhe jsonb not null,
  observacao text default '',
  substitui_id uuid references producoes(id),
  criado_em timestamptz not null default now()
);

create table if not exists perdas (
  id uuid primary key,
  data date not null,
  materia_id uuid references materias_primas(id),
  produto_id uuid references produtos(id),
  producao_id uuid references producoes(id),
  quantidade numeric not null check (quantidade > 0),
  unidade text,
  motivo text not null,
  custo_unitario numeric,
  custo_total numeric,
  criado_em timestamptz not null default now()
);

create table if not exists movimentos_estoque (
  id uuid primary key,
  data date not null,
  materia_id uuid references materias_primas(id),
  produto_id uuid references produtos(id),
  quantidade numeric not null,
  tipo text not null check (tipo in ('compra', 'producao_consumo', 'producao_entrada', 'perda', 'ajuste', 'estorno')),
  origem_tipo text,
  origem_id uuid,
  custo_unitario numeric,
  observacao text default '',
  criado_em timestamptz not null default now(),
  check (materia_id is not null or produto_id is not null)
);

create table if not exists estornos (
  id uuid primary key,
  entidade text not null,
  entidade_id uuid not null,
  motivo text not null,
  criado_em timestamptz not null default now()
);

create table if not exists auditoria (
  id uuid primary key,
  acao text not null,
  entidade text not null,
  entidade_id uuid,
  dados jsonb,
  usuario uuid default auth.uid(),
  criado_em timestamptz not null default now()
);

create unique index if not exists estornos_unico on estornos (entidade, entidade_id);
create index if not exists idx_itens_materia on compra_itens (materia_id);
create index if not exists idx_mov_materia on movimentos_estoque (materia_id);
create index if not exists idx_mov_produto on movimentos_estoque (produto_id);
create index if not exists idx_producoes_produto on producoes (produto_id);

-- --------------------------------------------------- REGRA: HISTÓRICO IMUTÁVEL
-- Qualquer UPDATE ou DELETE nas tabelas históricas é recusado pelo banco.
-- Cadastros podem ser excluídos só se nunca foram usados (as chaves estrangeiras impedem o resto).
create or replace function bloquear_alteracao() returns trigger
language plpgsql as $$
begin
  raise exception 'Operação % proibida em %: o histórico é imutável. Use um estorno.', tg_op, tg_table_name;
end $$;

do $$
declare t text;
begin
  foreach t in array array['compras','compra_itens','fichas_tecnicas','precos_produto','producoes','perdas','movimentos_estoque','estornos','auditoria'] loop
    execute format('drop trigger if exists trg_imutavel on %I', t);
    execute format('create trigger trg_imutavel before update or delete on %I for each row execute function bloquear_alteracao()', t);
  end loop;
end $$;

-- Medidas do papel travadas depois da primeira compra (não muda custo antigo).
create or replace function travar_materia_usada() returns trigger
language plpgsql as $$
begin
  if exists (select 1 from compra_itens where materia_id = old.id) and
     ((new.tipo is distinct from old.tipo and (new.tipo = 'papel' or old.tipo = 'papel')) or new.unidade_base is distinct from old.unidade_base or
      new.largura_cm is distinct from old.largura_cm or new.altura_cm is distinct from old.altura_cm or
      new.gramatura is distinct from old.gramatura or new.folhas_por_tonelada is distinct from old.folhas_por_tonelada or
      new.espessura_mm is distinct from old.espessura_mm or new.diametro_cm is distinct from old.diametro_cm or
      new.unidades_por_pacote is distinct from old.unidades_por_pacote) then
    raise exception 'Matéria-prima já usada em compras: tipo, unidade e medidas não podem mudar.';
  end if;
  return new;
end $$;
drop trigger if exists trg_travar_materia on materias_primas;
create trigger trg_travar_materia before update on materias_primas for each row execute function travar_materia_usada();

-- --------------------------------------------- GRAVAÇÃO EM LOTE (TRANSAÇÃO)
-- Recebe [{ "tabela": "...", "linhas": [...] }, ...] e grava tudo ou nada.
create or replace function registrar_lote(lote jsonb) returns void
language plpgsql security invoker as $$
declare
  bloco jsonb;
  t text;
  permitidas text[] := array['fornecedores','materias_primas','produtos','configuracoes','compras','compra_itens',
    'fichas_tecnicas','precos_produto','producoes','perdas','movimentos_estoque','estornos','auditoria'];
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

-- A coluna "usuario" da auditoria é preenchida pelo banco.
create or replace function auditoria_usuario() returns trigger
language plpgsql as $$
begin
  new.usuario := auth.uid();
  return new;
end $$;
drop trigger if exists trg_auditoria_usuario on auditoria;
create trigger trg_auditoria_usuario before insert on auditoria for each row execute function auditoria_usuario();

-- ------------------------------------------------------------ SEGURANÇA (RLS)
-- Só usuários logados acessam. Desative "Allow new users to sign up" no Supabase
-- e crie os usuários manualmente em Authentication -> Users.
do $$
declare t text;
begin
  foreach t in array array['fornecedores','materias_primas','produtos','configuracoes','compras','compra_itens',
    'fichas_tecnicas','precos_produto','producoes','perdas','movimentos_estoque','estornos','auditoria'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists ler on %I', t);
    execute format('drop policy if exists inserir on %I', t);
    execute format('create policy ler on %I for select to authenticated using (true)', t);
    execute format('create policy inserir on %I for insert to authenticated with check (true)', t);
  end loop;
  foreach t in array array['fornecedores','materias_primas','produtos','configuracoes'] loop
    execute format('drop policy if exists alterar on %I', t);
    execute format('create policy alterar on %I for update to authenticated using (true) with check (true)', t);
    execute format('drop policy if exists excluir on %I', t);
    execute format('create policy excluir on %I for delete to authenticated using (true)', t);
  end loop;
end $$;

revoke all on function registrar_lote(jsonb) from public, anon;
grant execute on function registrar_lote(jsonb) to authenticated;

-- Cadastros já usados podem ser "excluídos": ficam ocultos, o histórico continua.
alter table fornecedores add column if not exists excluido_em timestamptz;
alter table materias_primas add column if not exists excluido_em timestamptz;
alter table produtos add column if not exists excluido_em timestamptz;

-- ===================== Vendas (igual ao 009_vendas.sql) =====================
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
