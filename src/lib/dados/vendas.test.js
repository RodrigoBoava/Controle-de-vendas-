import { describe, it, expect, beforeEach } from 'vitest'
import { bancoMemoria } from './bancos.js'
import { carregarEstado, financeiroVendas, saldoMaterias, saldoProdutos, vendasAtivas, recebimentosAtivos, porId } from './derivados.js'
import * as S from './servicos.js'
import { periodo, relatorioVendas, statusPagamento, inicioSemana } from '../calc/vendas.js'

let db, st, cli, prod
const recarregar = async () => (st = await carregarEstado(db))

beforeEach(async () => {
  db = bancoMemoria()
  await recarregar()
  cli = await S.salvarCliente(db, { nome: 'Pizzaria Bella' })
  prod = await S.salvarProduto(db, { nome: 'Caixa Redonda', custoBase: 27.3, precoVenda: 48, impostosPct: 6 })
  await recarregar()
  await S.salvarFicha(db, st, { produtoId: prod, unidadesPorPacote: 25, itens: [{ tipo: 'custo', categoria: 'outros', descricao: 'x', valorPorPacote: 0.5 }] })
  await recarregar()
})

describe('períodos', () => {
  it('semana vai de segunda a domingo', () => {
    expect(inicioSemana('2026-12-03')).toBe('2026-11-30') // quinta -> segunda
    expect(inicioSemana('2026-12-06')).toBe('2026-11-30') // domingo
    const p = periodo('semana', '2026-12-01')
    expect([p.inicio, p.fim]).toEqual(['2026-11-30', '2026-12-06'])
    expect(p.fatias).toHaveLength(7)
  })
  it('mês fecha no último dia e divide em semanas', () => {
    const p = periodo('mes', '2026-02')
    expect([p.inicio, p.fim]).toEqual(['2026-02-01', '2026-02-28'])
    expect(p.fatias[0]).toMatchObject({ inicio: '2026-02-01', fim: '2026-02-01' }) // 01/02/2026 é domingo
    expect(p.fatias.at(-1).fim).toBe('2026-02-28')
    expect(periodo('mes', '2026-12').proximo).toBe('2027-01')
    expect(periodo('mes', '2026-01').anterior).toBe('2025-12')
  })
  it('ano tem 12 meses', () => {
    const p = periodo('ano', '2026')
    expect([p.inicio, p.fim, p.fatias.length]).toEqual(['2026-01-01', '2026-12-31', 12])
  })
})

describe('status do pagamento', () => {
  it.each([
    [{ total: 100, recebido: 100 }, 'pago'],
    [{ total: 100, recebido: 40 }, 'parcial'],
    [{ total: 100, recebido: 0 }, 'a_receber'],
    [{ total: 100, recebido: 0, vencimento: '2026-11-01', hoje: '2026-12-01' }, 'vencido'],
  ])('%o -> %s', (dados, esperado) => expect(statusPagamento(dados)).toBe(esperado))
})

describe('vendas', () => {
  it('registra venda paga, baixa estoque e guarda o custo do momento', async () => {
    await S.registrarVenda(db, st, { data: '2026-12-01', clienteId: cli, forma: 'pix', pagamento: 'pago', itens: [{ produtoId: prod, quantidade: 10, unidade: 'pacote', precoUnitario: 48 }] })
    await recarregar()
    const [v] = vendasAtivas(st)
    expect(v.valorTotal).toBe(480)
    expect(v.custoTotal).toBe(273)
    expect(v.status).toBe('pago')
    expect(saldoProdutos(st)[prod]).toBe(-10)
  })

  it('venda por unidade converte para pacotes pela ficha', async () => {
    await S.registrarVenda(db, st, { data: '2026-12-01', clienteId: cli, forma: 'dinheiro', pagamento: 'a_receber', itens: [{ produtoId: prod, quantidade: 50, unidade: 'un', precoUnitario: 2 }] })
    await recarregar()
    const [v] = vendasAtivas(st)
    expect(v.itens[0].quantidadePacotes).toBe(2)
    expect(v.valorTotal).toBe(100)
    expect(v.status).toBe('a_receber')
  })

  it('pagamento em partes e por formas diferentes', async () => {
    const venda = await S.registrarVenda(db, st, { data: '2026-12-01', clienteId: cli, forma: 'pix', pagamento: 'a_receber', vencimento: '2026-12-10', itens: [{ produtoId: prod, quantidade: 5, unidade: 'pacote', precoUnitario: 48 }] })
    await recarregar()
    await S.registrarRecebimento(db, st, { vendaId: venda.id, data: '2026-12-02', valor: 100, forma: 'dinheiro' })
    await recarregar()
    expect(financeiroVendas(st, '2026-12-03')[venda.id]).toMatchObject({ recebido: 100, saldo: 140, status: 'parcial' })
    await expect(S.registrarRecebimento(db, st, { vendaId: venda.id, data: '2026-12-03', valor: 200, forma: 'pix' })).rejects.toThrow('saldo')
    await S.registrarRecebimento(db, st, { vendaId: venda.id, data: '2026-12-03', valor: 140, forma: 'pix' })
    await recarregar()
    expect(financeiroVendas(st)[venda.id].status).toBe('pago')
    const r = recebimentosAtivos(st).find((x) => x.valor === 140)
    await S.cancelarRecebimento(db, st, r.id, 'lançado errado')
    await recarregar()
    expect(financeiroVendas(st, '2026-12-03')[venda.id].saldo).toBe(140)
  })

  it('cancelar devolve o estoque e tira do relatório', async () => {
    const venda = await S.registrarVenda(db, st, { data: '2026-12-01', clienteId: cli, forma: 'pix', pagamento: 'pago', itens: [{ produtoId: prod, quantidade: 10, unidade: 'pacote', precoUnitario: 48 }] })
    await recarregar()
    await S.cancelarVenda(db, st, venda.id, 'cliente desistiu')
    await recarregar()
    expect(vendasAtivas(st)).toHaveLength(0)
    expect(saldoProdutos(st)[prod] || 0).toBe(0)
    expect(recebimentosAtivos(st)).toHaveLength(0)
  })

  it('corrigir mantém os pagamentos já recebidos', async () => {
    const venda = await S.registrarVenda(db, st, { data: '2026-12-01', clienteId: cli, forma: 'pix', pagamento: 'a_receber', itens: [{ produtoId: prod, quantidade: 10, unidade: 'pacote', precoUnitario: 48 }] })
    await recarregar()
    await S.registrarRecebimento(db, st, { vendaId: venda.id, data: '2026-12-01', valor: 200, forma: 'pix' })
    await recarregar()
    await S.corrigirVenda(db, st, venda.id, { data: '2026-12-01', clienteId: cli, forma: 'pix', pagamento: 'a_receber', itens: [{ produtoId: prod, quantidade: 8, unidade: 'pacote', precoUnitario: 48 }] }, 'eram 8')
    await recarregar()
    const ativas = vendasAtivas(st)
    expect(ativas).toHaveLength(1)
    expect(ativas[0]).toMatchObject({ valorTotal: 384, recebido: 200, substituiId: venda.id })
    expect(saldoProdutos(st)[prod]).toBe(-8)
  })

  it('corrigir para "vai pagar depois" tira o pagamento marcado por engano na venda', async () => {
    const venda = await S.registrarVenda(db, st, { data: '2026-12-01', clienteId: cli, forma: 'pix', pagamento: 'pago', itens: [{ produtoId: prod, quantidade: 5, unidade: 'pacote', precoUnitario: 48 }] })
    await recarregar()
    expect(vendasAtivas(st)[0]).toMatchObject({ recebido: 240, status: 'pago' })
    await S.corrigirVenda(db, st, venda.id, { data: '2026-12-01', clienteId: cli, forma: 'pix', pagamento: 'a_receber', itens: [{ produtoId: prod, quantidade: 5, unidade: 'pacote', precoUnitario: 48 }] }, 'vai pagar depois')
    await recarregar()
    const [v] = vendasAtivas(st)
    expect(v).toMatchObject({ recebido: 0, status: 'a_receber' })
    expect(saldoProdutos(st)[prod]).toBe(-5)
  })

  it('não deixa cancelar a mesma venda duas vezes', async () => {
    const venda = await S.registrarVenda(db, st, { data: '2026-12-01', clienteId: cli, forma: 'pix', pagamento: 'pago', itens: [{ produtoId: prod, quantidade: 2, unidade: 'pacote', precoUnitario: 48 }] })
    await recarregar()
    await S.cancelarVenda(db, st, venda.id, 'teste')
    await recarregar()
    await expect(S.cancelarVenda(db, st, venda.id, 'de novo')).rejects.toThrow(/já foi cancelada/)
    expect(saldoProdutos(st)[prod]).toBe(0)
  })

  it('produto de revenda sai direto da matéria-prima comprada, e o cancelamento devolve', async () => {
    const forn = await S.salvarFornecedor(db, { nome: 'Fornecedor' })
    await recarregar()
    const env = await S.salvarMateria(db, st, { nome: 'Envelope', tipo: 'envelope', unidadeBase: 'un', unidadesPorPacote: 250 })
    const revenda = await S.salvarProduto(db, { nome: 'Envelope', revenda: true, precoVenda: 65 })
    await recarregar()
    await S.registrarCompra(db, st, { fornecedorId: forn, data: '2026-11-01', itens: [{ materiaId: env, quantidade: 25000, unidade: 'un', precoUnitario: 0.1992 }] })
    await recarregar()
    await S.salvarFicha(db, st, { produtoId: revenda, unidadesPorPacote: 250, itens: [{ tipo: 'material', materiaId: env, quantidadePorPacote: 250 }] })
    await recarregar()
    expect(saldoProdutos(st)[revenda]).toBe(100)
    const venda = await S.registrarVenda(db, st, { data: '2026-12-01', clienteId: cli, forma: 'pix', pagamento: 'pago', itens: [{ produtoId: revenda, quantidade: 2, unidade: 'pacote', precoUnitario: 65 }] })
    await recarregar()
    expect(saldoMaterias(st)[env]).toBe(24500)
    expect(saldoProdutos(st)[revenda]).toBe(98)
    await S.cancelarVenda(db, st, venda.id, 'teste')
    await recarregar()
    expect(saldoMaterias(st)[env]).toBe(25000)
  })

  it('revenda sem matéria-prima na ficha não deixa vender', async () => {
    const revenda = await S.salvarProduto(db, { nome: 'Mesinha', revenda: true, precoVenda: 35 })
    await recarregar()
    await expect(S.registrarVenda(db, st, { data: '2026-12-01', clienteId: cli, forma: 'pix', pagamento: 'pago', itens: [{ produtoId: revenda, quantidade: 1, unidade: 'pacote', precoUnitario: 35 }] })).rejects.toThrow(/revenda/)
  })

  it('não aceita nº de pedido repetido, mas deixa editar a venda mantendo o número', async () => {
    const a = await S.registrarVenda(db, st, { data: '2026-12-01', clienteId: cli, numero: '001', forma: 'pix', pagamento: 'pago', itens: [{ produtoId: prod, quantidade: 1, unidade: 'pacote', precoUnitario: 48 }] })
    await recarregar()
    await expect(S.registrarVenda(db, st, { data: '2026-12-01', clienteId: cli, numero: '001', forma: 'pix', pagamento: 'pago', itens: [{ produtoId: prod, quantidade: 1, unidade: 'pacote', precoUnitario: 48 }] })).rejects.toThrow(/Já existe/)
    await S.corrigirVenda(db, st, a.id, { data: '2026-12-01', clienteId: cli, numero: '001', forma: 'pix', pagamento: 'a_receber', itens: [{ produtoId: prod, quantidade: 2, unidade: 'pacote', precoUnitario: 48 }] }, 'ajuste')
    await recarregar()
    expect(vendasAtivas(st)).toHaveLength(1)
  })

  it('relatório do mês por produto, com desconto rateado e lucro', async () => {
    await S.registrarVenda(db, st, { data: '2026-12-01', clienteId: cli, forma: 'pix', pagamento: 'pago', desconto: 40, frete: 10, itens: [{ produtoId: prod, quantidade: 10, unidade: 'pacote', precoUnitario: 48 }] })
    await S.registrarVenda(db, st, { data: '2026-11-28', clienteId: cli, forma: 'pix', pagamento: 'pago', itens: [{ produtoId: prod, quantidade: 1, unidade: 'pacote', precoUnitario: 48 }] })
    await recarregar()
    const rel = relatorioVendas({ vendas: vendasAtivas(st), recebimentos: recebimentosAtivos(st), produtos: porId(st.produtos), clientes: porId(st.clientes), per: periodo('mes', '2026-12') })
    expect(rel.totais.vendas).toBe(1)
    const p = rel.produtos[0]
    expect(p.pacotes).toBe(10)
    expect(p.unidades).toBe(250)
    expect(p.receita).toBeCloseTo(440, 6) // 480 - 40 de desconto
    expect(p.lucroBruto).toBeCloseTo(440 - 273, 6)
    expect(rel.totais.lucroLiquido).toBeCloseTo(440 - 273 - 440 * 0.06, 6)
    expect(rel.totais.frete).toBe(10)
    expect(rel.totais.recebidoNoPeriodo).toBe(450)
    expect(rel.formas).toEqual([{ forma: 'pix', valor: 450 }])
    const semana = rel.fatias.find((f) => f.inicio <= '2026-12-01' && f.fim >= '2026-12-01')
    expect(semana.pacotes).toBe(10)
  })
})

describe('ficha técnica: custo adicional', () => {
  it('exige o valor por pacote e aceita "0,50" já convertido', async () => {
    await expect(S.salvarFicha(db, st, { produtoId: prod, unidadesPorPacote: 25, itens: [{ tipo: 'custo', categoria: 'energia', descricao: '', valorPorPacote: '' }] })).rejects.toThrow('quanto custa por pacote')
    await S.salvarFicha(db, st, { produtoId: prod, unidadesPorPacote: 25, itens: [{ tipo: 'custo', categoria: 'energia', descricao: 'Luz', valorPorPacote: '0.50' }] })
    await recarregar()
    const f = st.fichas_tecnicas.filter((x) => x.produtoId === prod).sort((a, b) => b.versao - a.versao)[0]
    expect(f.itens[0].valorPorPacote).toBe(0.5)
  })
})
