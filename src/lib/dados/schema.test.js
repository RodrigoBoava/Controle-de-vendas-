// Testa o schema do Supabase (supabase/migrations) num Postgres real em memória (PGlite).
import { describe, it, expect, beforeAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { bancoMemoria, _conversao } from './bancos.js'
import { carregarEstado } from './derivados.js'
import * as S from './servicos.js'

const ORDEM = ['fornecedores', 'materias_primas', 'produtos', 'compras', 'compra_itens', 'fichas_tecnicas', 'precos_produto', 'producoes', 'perdas', 'clientes', 'vendas', 'venda_itens', 'recebimentos', 'movimentos_estoque', 'estornos', 'auditoria']
let pg, st

async function falha(sql) {
  try {
    await pg.query(sql)
  } catch (e) {
    return e.message
  }
  return null
}

beforeAll(async () => {
  pg = new PGlite()
  await pg.exec(`create schema auth;
    create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
    create role authenticated; create role anon;`)
  await pg.exec(readFileSync(new URL('../../../supabase/migrations/001_fase1.sql', import.meta.url), 'utf8'))

  const db = bancoMemoria()
  st = await carregarEstado(db)
  const forn = await S.salvarFornecedor(db, { nome: 'Forn' })
  const papel = await S.salvarMateria(db, st, { nome: 'Papel', tipo: 'papel', larguraCm: 80, alturaCm: 100, gramatura: 1000 })
  const prod = await S.salvarProduto(db, { nome: 'Caixa', impostosPct: 6 })
  st = await carregarEstado(db)
  const { compra } = await S.registrarCompra(db, st, { fornecedorId: forn, data: '2026-10-01', itens: [{ materiaId: papel, quantidade: 100, unidade: 'kg', precoUnitario: 5 }] })
  st = await carregarEstado(db)
  await S.salvarFicha(db, st, { produtoId: prod, unidadesPorPacote: 25, itens: [{ tipo: 'papel', materiaId: papel, pecasPorFolha: 6 }] })
  st = await carregarEstado(db)
  await S.definirPreco(db, st, { produtoId: prod, preco: 43 })
  st = await carregarEstado(db)
  await S.registrarProducao(db, st, { produtoId: prod, pacotes: 5, perdasExtras: [{ materiaId: papel, quantidade: 1 }] })
  st = await carregarEstado(db)
  await S.estornarCompra(db, st, compra.id, 'teste')
  st = await carregarEstado(db)
  const cli = await S.salvarCliente(db, { nome: 'Cliente', telefone: '11 99999-0000' })
  st = await carregarEstado(db)
  const venda = await S.registrarVenda(db, st, { data: '2026-12-01', clienteId: cli, forma: 'pix', pagamento: 'a_receber', vencimento: '2026-12-15', desconto: 5, frete: 10, itens: [{ produtoId: prod, quantidade: 50, unidade: 'un', precoUnitario: 2 }] })
  st = await carregarEstado(db)
  await S.registrarRecebimento(db, st, { vendaId: venda.id, data: '2026-12-02', valor: 50, forma: 'dinheiro' })
  st = await carregarEstado(db)
  await S.corrigirVenda(db, st, venda.id, { data: '2026-12-01', clienteId: cli, forma: 'pix', pagamento: 'pago', itens: [{ produtoId: prod, quantidade: 3, unidade: 'pacote', precoUnitario: 43 }] }, 'teste')
  st = await carregarEstado(db)
  const lote = ORDEM.map((t) => ({ tabela: t, linhas: st[t].map(_conversao.paraSnake) }))
  await pg.query('select registrar_lote($1::jsonb)', [JSON.stringify(lote)])
})

describe('Schema Supabase', () => {
  it('todas as colunas do app existem no banco (gravação em lote)', async () => {
    for (const t of ORDEM) {
      const r = await pg.query(`select count(*)::int n from ${t}`)
      expect(r.rows[0].n, t).toBe(st[t].length)
    }
  })
  it('dados voltam iguais (ida e volta)', async () => {
    const p = _conversao.paraCamel((await pg.query('select * from producoes')).rows[0])
    expect(Number(p.custoTotal)).toBe(st.producoes[0].custoTotal)
    expect(p.detalhe[0].custoUnitario).toBeCloseTo(st.producoes[0].detalhe[0].custoUnitario, 10)
  })
  it('histórico é imutável no banco', async () => {
    expect(await falha('update compras set frete = 0')).toContain('imutável')
    expect(await falha('delete from producoes')).toContain('imutável')
    expect(await falha('delete from estornos')).toContain('imutável')
  })
  it('cadastro usado não pode ser excluído; cadastro novo pode', async () => {
    expect(await falha('delete from produtos')).toContain('foreign key')
    await pg.query(`insert into fornecedores (id, nome) values ('00000000-0000-0000-0000-0000000000aa', 'Teste')`)
    expect(await falha(`delete from fornecedores where id = '00000000-0000-0000-0000-0000000000aa'`)).toBeNull()
  })
  it('migrações 002 e 004 rodam por cima da 001 sem erro', async () => {
    await pg.exec(readFileSync(new URL('../../../supabase/migrations/002_editar_excluir.sql', import.meta.url), 'utf8'))
    await pg.exec(readFileSync(new URL('../../../supabase/migrations/004_discos_pacotes.sql', import.meta.url), 'utf8'))
    expect(await falha(`insert into materias_primas (id, nome, tipo, unidade_base, largura_cm, altura_cm) values ('00000000-0000-0000-0000-0000000000bb','x','papel','folha',80,100)`)).toContain('check')
  })
  it('papel por folhas/tonelada com frete e IPI por item grava no banco', async () => {
    const db = bancoMemoria()
    let s2 = await carregarEstado(db)
    const f = await S.salvarFornecedor(db, { nome: 'F2' })
    const m = await S.salvarMateria(db, s2, { nome: 'Paraná 1,5', tipo: 'papel', larguraCm: 80, alturaCm: 100, espessuraMm: 1.5, folhasPorTonelada: 1100 })
    s2 = await carregarEstado(db)
    await S.registrarCompra(db, s2, { fornecedorId: f, data: '2026-12-01', itens: [{ materiaId: m, quantidade: 2, unidade: 't', precoUnitario: 5800, freteValor: 250, freteForma: 't', ipiValor: 0.15, ipiForma: 'kg' }] })
    s2 = await carregarEstado(db)
    expect(s2.compra_itens[0].custoTotal).toBe(12400)
    const lote = ['fornecedores', 'materias_primas', 'compras', 'compra_itens', 'movimentos_estoque'].map((t) => ({ tabela: t, linhas: s2[t].map(_conversao.paraSnake) }))
    await pg.query('select registrar_lote($1::jsonb)', [JSON.stringify(lote)])
    const r = (await pg.query(`select * from compra_itens where materia_id = '${m}'`)).rows[0]
    expect(Number(r.ipi_item)).toBe(300)
    expect(Number(r.frete_item)).toBe(500)
  })
  it('medidas do papel travadas após compra; nome pode mudar', async () => {
    expect(await falha('update materias_primas set gramatura = 900')).toContain('já usada')
    expect(await falha(`update materias_primas set nome = 'Novo'`)).toBeNull()
  })
  it('lote é tudo-ou-nada e só aceita tabelas do sistema', async () => {
    const antes = (await pg.query('select count(*)::int n from fornecedores')).rows[0].n
    const erro = await falha(`select registrar_lote('[{"tabela":"fornecedores","linhas":[{"id":"00000000-0000-0000-0000-000000000001","nome":"X","ativo":true,"criado_em":"2026-01-01"}]},{"tabela":"compras","linhas":[{"id":"00000000-0000-0000-0000-000000000002"}]}]'::jsonb)`)
    expect(erro).toBeTruthy()
    expect((await pg.query('select count(*)::int n from fornecedores')).rows[0].n).toBe(antes)
    expect(await falha(`select registrar_lote('[{"tabela":"pg_user","linhas":[]}]'::jsonb)`)).toContain('não permitida')
  })
})

describe('Schema Supabase — vendas', () => {
  it('vendas, itens e recebimentos são imutáveis', async () => {
    for (const t of ['vendas', 'venda_itens', 'recebimentos']) {
      expect(await falha(`update ${t} set criado_em = now()`), t).toContain('imutável')
    }
  })
  it('aceita movimento de estoque do tipo venda e recusa forma de pagamento inválida', async () => {
    const r = await pg.query("select count(*)::int n from movimentos_estoque where tipo = 'venda'")
    expect(r.rows[0].n).toBe(2)
    const v = (await pg.query('select id from vendas limit 1')).rows[0].id
    expect(await falha(`insert into recebimentos (id, venda_id, data, valor, forma) values (gen_random_uuid(), '${v}', '2026-12-01', 1, 'fiado')`)).toBeTruthy()
  })
})
