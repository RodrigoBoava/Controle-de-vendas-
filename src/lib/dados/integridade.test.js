// Testes de integração: fluxo real compra -> ficha -> preço -> produção -> nova compra.
// Verifica as regras de integridade da seção 22.2.

import { describe, it, expect, beforeEach } from 'vitest'
import { bancoMemoria } from './bancos.js'
import { carregarEstado, custosVigentes, custeioProduto, saldoMaterias, saldoProdutos, alertas, impactoDoItem, itensCompra, situacao, movimentosAtivos } from './derivados.js'
import { saldos } from '../calc/estoque.js'
import * as S from './servicos.js'

let db, ids
const recarregar = () => carregarEstado(db)

beforeEach(async () => {
  db = bancoMemoria()
  let st = await recarregar()
  const forn = await S.salvarFornecedor(db, { nome: 'Papelaria Sul' })
  const papel = await S.salvarMateria(db, st, { nome: 'Papel Paraná 80x100', tipo: 'papel', larguraCm: 80, alturaCm: 100, gramatura: 1000 })
  const saco = await S.salvarMateria(db, st, { nome: 'Saco plástico', tipo: 'plastico', unidadeBase: 'un' })
  const prod = await S.salvarProduto(db, { nome: 'Caixa Oitavada Nº30', impostosPct: 6, despesasVarPct: 3, fretePorPacote: 1, margemMinimaPct: 38, margemCriticaPct: 20, margemAlvoPct: 40 })
  st = await recarregar()
  await S.registrarCompra(db, st, {
    fornecedorId: forn, data: '2026-10-01', numeroNf: '100', frete: 260,
    itens: [
      { materiaId: papel, quantidade: 1000, unidade: 'kg', precoUnitario: 5 },
      { materiaId: saco, quantidade: 2000, unidade: 'un', precoUnitario: 0.1 },
    ],
  })
  st = await recarregar()
  await S.salvarFicha(db, st, {
    produtoId: prod, unidadesPorPacote: 25,
    itens: [
      { tipo: 'papel', materiaId: papel, pecasPorFolha: 6, desperdicioPct: 5 },
      { tipo: 'material', materiaId: saco, quantidadePorPacote: 1 },
      { tipo: 'custo', categoria: 'energia', valorPorPacote: 0.5 },
      { tipo: 'custo', categoria: 'mao_de_obra', valorPorPacote: 2 },
    ],
  })
  st = await recarregar()
  await S.definirPreco(db, st, { produtoId: prod, preco: 43, data: '2026-10-02' })
  ids = { forn, papel, saco, prod }
})

describe('Fluxo completo e integridade', () => {
  it('compra gera estoque e custo vigente', async () => {
    const st = await recarregar()
    expect(saldoMaterias(st)[ids.papel]).toBeCloseTo(1250, 6)
    expect(saldoMaterias(st)[ids.saco]).toBe(2000)
    expect(custosVigentes(st)[ids.papel].custoUnitarioBase).toBeCloseTo(4.2, 6)
    expect(custeioProduto(st, ids.prod).custoPorPacote).toBeCloseTo(20.98, 6)
    expect(st.precos_produto[0].custoReferencia).toBeCloseTo(20.98, 6)
  })

  it('produção grava retrato de custo e NÃO muda após nova compra', async () => {
    let st = await recarregar()
    const p = await S.registrarProducao(db, st, { produtoId: ids.prod, data: '2026-10-05', pacotes: 100, pacotesRefugados: 2, perdasExtras: [{ materiaId: ids.papel, quantidade: 10, motivo: 'Corte errado' }] })
    expect(p.custoTotal).toBeCloseTo(2098 + 42, 2) // 10 folhas × 4,20 de perda extra
    expect(p.custoPorPacoteReal).toBeCloseTo(2140 / 98, 5)
    st = await recarregar()
    expect(saldoMaterias(st)[ids.papel]).toBeCloseTo(1250 - 437.5 - 10, 6)
    expect(saldoProdutos(st)[ids.prod]).toBe(98)

    // Nova compra mais cara
    await S.registrarCompra(db, st, { fornecedorId: ids.forn, data: '2026-11-10', numeroNf: '200', itens: [{ materiaId: ids.papel, quantidade: 1000, unidade: 'kg', precoUnitario: 5.5 }] })
    st = await recarregar()
    expect(custeioProduto(st, ids.prod).custoPorPacote).toBeCloseTo(21.855, 6) // futuras produções
    const antiga = st.producoes.find((x) => x.id === p.id)
    expect(antiga.custoTotal).toBeCloseTo(2140, 2) // produção antiga intacta
    expect(antiga.detalhe[0].custoUnitario).toBeCloseTo(4.2, 6)
    expect(antiga.detalhe[0].origem.numeroNf).toBe('100') // rastreabilidade
  })

  it('nova versão da ficha não altera produção antiga', async () => {
    let st = await recarregar()
    const p = await S.registrarProducao(db, st, { produtoId: ids.prod, pacotes: 10 })
    await S.salvarFicha(db, st, { produtoId: ids.prod, unidadesPorPacote: 25, itens: [{ tipo: 'papel', materiaId: ids.papel, pecasPorFolha: 4 }] })
    st = await recarregar()
    expect(custeioProduto(st, ids.prod).ficha.versao).toBe(2)
    const antiga = st.producoes.find((x) => x.id === p.id)
    expect(antiga.fichaVersao).toBe(1)
    expect(antiga.custoPorPacotePrevisto).toBeCloseTo(20.98, 6)
    expect(st.fichas_tecnicas.length).toBe(2)
  })

  it('alerta aparece após aumento e impacto é calculado', async () => {
    let st = await recarregar()
    expect(alertas(st)[0].nivel).toBeNull()
    await S.registrarCompra(db, st, { fornecedorId: ids.forn, data: '2026-11-10', itens: [{ materiaId: ids.papel, quantidade: 1000, unidade: 'kg', precoUnitario: 5.5 }] })
    st = await recarregar()
    const a = alertas(st)[0]
    expect(a.nivel).toBe('atencao')
    expect(a.mensagens[0]).toContain('aumentou 4,2%')
    const item = itensCompra(st).at(-1)
    const imp = impactoDoItem(st, item)[0]
    expect(imp.custoAntes).toBeCloseTo(20.98, 6)
    expect(imp.custoDepois).toBeCloseTo(21.855, 6)
    expect(imp.margemAntes).toBeCloseTo(39.883721, 4)
    expect(imp.margemDepois).toBeCloseTo(37.848837, 4)
    // O preço NÃO foi alterado automaticamente
    expect(st.precos_produto.length).toBe(1)
  })

  it('produção com data retroativa usa o custo vigente naquela data', async () => {
    let st = await recarregar()
    await S.registrarCompra(db, st, { fornecedorId: ids.forn, data: '2026-11-10', itens: [{ materiaId: ids.papel, quantidade: 1000, unidade: 'kg', precoUnitario: 5.5 }] })
    st = await recarregar()
    const antiga = await S.registrarProducao(db, st, { produtoId: ids.prod, data: '2026-10-20', pacotes: 1 })
    const nova = await S.registrarProducao(db, st, { produtoId: ids.prod, data: '2026-11-15', pacotes: 1 })
    expect(antiga.custoPorPacotePrevisto).toBeCloseTo(20.98, 6)
    expect(nova.custoPorPacotePrevisto).toBeCloseTo(21.855, 6)
    await expect(S.registrarProducao(db, st, { produtoId: ids.prod, data: '2026-09-01', pacotes: 1 })).rejects.toThrow('incompleto')
  })

  it('margem desejada não pode ficar abaixo da mínima', async () => {
    await expect(S.salvarProduto(db, { nome: 'X', margemMinimaPct: 30, margemAlvoPct: 20 })).rejects.toThrow('desejada')
  })

  it('estorno de compra devolve estoque e volta o custo, sem apagar nada', async () => {
    let st = await recarregar()
    const { compra } = await S.registrarCompra(db, st, { fornecedorId: ids.forn, data: '2026-11-10', itens: [{ materiaId: ids.papel, quantidade: 1000, unidade: 'kg', precoUnitario: 5.5 }] })
    st = await recarregar()
    await S.estornarCompra(db, st, compra.id, 'NF lançada em duplicidade')
    st = await recarregar()
    expect(st.compras.length).toBe(2) // nada apagado
    expect(custosVigentes(st)[ids.papel].custoUnitarioBase).toBeCloseTo(4.2, 6)
    expect(saldoMaterias(st)[ids.papel]).toBeCloseTo(1250, 6)
    await expect(S.estornarCompra(db, st, compra.id, 'de novo')).rejects.toThrow('já foi estornada')
  })

  it('estorno de produção devolve matéria-prima e retira produto acabado', async () => {
    let st = await recarregar()
    const p = await S.registrarProducao(db, st, { produtoId: ids.prod, pacotes: 10, perdasExtras: [{ materiaId: ids.papel, quantidade: 2 }] })
    st = await recarregar()
    await S.estornarProducao(db, st, p.id, 'Lançada errado')
    st = await recarregar()
    expect(saldoMaterias(st)[ids.papel]).toBeCloseTo(1250, 6)
    expect(saldoProdutos(st)[ids.prod]).toBe(0)
  })

  it('tabelas históricas não podem ser alteradas', async () => {
    const st = await recarregar()
    await expect(db.alterar('compras', st.compras[0].id, { frete: 0 })).rejects.toThrow('histórica')
    await expect(db.alterar('producoes', 'x', {})).rejects.toThrow('histórica')
  })

  it('medidas do papel ficam travadas depois da primeira compra', async () => {
    const st = await recarregar()
    const m = st.materias_primas.find((x) => x.id === ids.papel)
    await expect(S.salvarMateria(db, st, { ...m, gramatura: 900 })).rejects.toThrow('já tem compras')
    await S.salvarMateria(db, st, { ...m, nome: 'Papel Paraná 80x100 (novo nome)' })
  })

  it('insumo não-papel nunca fica com unidade "folha"', async () => {
    const st = await recarregar()
    const id = await S.salvarMateria(db, st, { nome: 'Fita', tipo: 'plastico', unidadeBase: 'folha' })
    const m = (await recarregar()).materias_primas.find((x) => x.id === id)
    expect(m.unidadeBase).toBe('un')
  })

  it('preço não pode ser definido com custo incompleto', async () => {
    let st = await recarregar()
    const novo = await S.salvarMateria(db, st, { nome: 'Cola', tipo: 'outro', unidadeBase: 'kg' })
    st = await recarregar()
    await S.salvarFicha(db, st, { produtoId: ids.prod, unidadesPorPacote: 25, itens: [{ tipo: 'material', materiaId: novo, quantidadePorPacote: 0.1 }] })
    st = await recarregar()
    await expect(S.definirPreco(db, st, { produtoId: ids.prod, preco: 50 })).rejects.toThrow('sem compra')
    await expect(S.registrarProducao(db, st, { produtoId: ids.prod, pacotes: 1 })).rejects.toThrow('incompleto')
  })

  it('corrigir compra: original fica como corrigida, custo e estoque refletem só a nova', async () => {
    let st = await recarregar()
    const orig = st.compras[0]
    await S.corrigirCompra(db, st, orig.id, {
      fornecedorId: ids.forn, data: '2026-10-01', numeroNf: '100', frete: 260,
      itens: [
        { materiaId: ids.papel, quantidade: 800, unidade: 'kg', precoUnitario: 5 },
        { materiaId: ids.saco, quantidade: 2000, unidade: 'un', precoUnitario: 0.1 },
      ],
    }, 'Quantidade errada')
    st = await recarregar()
    expect(situacao(st, 'compras', orig.id)).toBe('corrigida')
    expect(st.compras.length).toBe(2)
    expect(saldoMaterias(st)[ids.papel]).toBeCloseTo(1000, 6)
    // 4000 + 200 mercadoria; frete papel = 260 × 4000/4200
    expect(custosVigentes(st)[ids.papel].custoUnitarioBase).toBeCloseTo((4000 + 247.62) / 1000, 6)
    // visão limpa do estoque bate com o saldo real
    expect(saldos(movimentosAtivos(st))[ids.papel]).toBeCloseTo(saldoMaterias(st)[ids.papel], 6)
  })

  it('corrigir produção e excluir perda avulsa', async () => {
    let st = await recarregar()
    const p = await S.registrarProducao(db, st, { produtoId: ids.prod, pacotes: 10 })
    st = await recarregar()
    await S.corrigirProducao(db, st, p.id, { produtoId: ids.prod, pacotes: 12 }, 'eram 12')
    st = await recarregar()
    expect(situacao(st, 'producoes', p.id)).toBe('corrigida')
    expect(saldoProdutos(st)[ids.prod]).toBe(12)
    const perda = await S.registrarPerda(db, st, { materiaId: ids.papel, quantidade: 5, motivo: 'molhou' })
    st = await recarregar()
    await S.estornarPerda(db, st, perda.id, 'lançada errado')
    st = await recarregar()
    expect(saldoMaterias(st)[ids.papel]).toBeCloseTo(1250 - 12 * 4.375, 6)
    expect(saldos(movimentosAtivos(st))[ids.papel]).toBeCloseTo(saldoMaterias(st)[ids.papel], 6)
  })

  it('excluir cadastro: só se nunca usado; senão arquivar', async () => {
    let st = await recarregar()
    await expect(S.excluirCadastro(db, st, 'fornecedores', ids.forn)).rejects.toThrow('Arquivar')
    await expect(S.excluirCadastro(db, st, 'produtos', ids.prod)).rejects.toThrow('já usado')
    const novo = await S.salvarFornecedor(db, { nome: 'Errado' })
    st = await recarregar()
    await S.excluirCadastro(db, st, 'fornecedores', novo)
    await S.definirAtivo(db, 'produtos', ids.prod, false)
    st = await recarregar()
    expect(st.fornecedores.some((f) => f.id === novo)).toBe(false)
    expect(st.produtos.find((p) => p.id === ids.prod).ativo).toBe(false)
    await expect(db.excluir('compras', st.compras[0].id)).rejects.toThrow('histórica')
  })

  it('caso real: pacote com 25 tampas (disco 130) + 25 fundos (disco 110)', async () => {
    let st = await recarregar()
    const d110 = await S.salvarMateria(db, st, { nome: 'Papel Paraná 110', tipo: 'papel', unidadeBase: 'disco', pacotesPorTonelada: 100, unidadesPorPacote: 121 })
    const d130 = await S.salvarMateria(db, st, { nome: 'Papel Paraná 130', tipo: 'papel', unidadeBase: 'disco', pacotesPorTonelada: 100, unidadesPorPacote: 143 })
    st = await recarregar()
    expect(st.materias_primas.find((m) => m.id === d110)).toMatchObject({ unidadeBase: 'disco', folhasPorTonelada: 12100 })
    await S.registrarCompra(db, st, {
      fornecedorId: ids.forn, data: '2026-12-01',
      itens: [
        { materiaId: d110, quantidade: 1, unidade: 't', precoUnitario: 6019.2, ipiValor: 117.37, ipiForma: 't', freteValor: 717, freteForma: 't' },
        { materiaId: d130, quantidade: 1, unidade: 't', precoUnitario: 6092.35, ipiValor: 118.8, ipiForma: 't', freteValor: 717, freteForma: 't' },
      ],
    })
    st = await recarregar()
    const c = custosVigentes(st)
    expect(c[d110].custoUnitarioBase).toBeCloseTo(6853.57 / 12100, 6)
    expect(c[d130].custoUnitarioBase).toBeCloseTo(6928.15 / 14300, 6)
    expect(saldoMaterias(st)[d130]).toBeCloseTo(14300, 6)
    const prod = await S.salvarProduto(db, { nome: 'Caixa redonda (tampa 130 + fundo 110)' })
    st = await recarregar()
    await S.salvarFicha(db, st, {
      produtoId: prod, unidadesPorPacote: 25,
      itens: [
        { tipo: 'papel', materiaId: d130, pecasPorFolha: 1, pecasPorUnidade: 1 },
        { tipo: 'papel', materiaId: d110, pecasPorFolha: 1, pecasPorUnidade: 1 },
      ],
    })
    st = await recarregar()
    // 25 × 0,484486 + 25 × 0,566411 = 26,2724
    expect(custeioProduto(st, prod).custoPorPacote).toBeCloseTo(25 * (6928.15 / 14300) + 25 * (6853.57 / 12100), 4)
    expect(custeioProduto(st, prod).custoPorPacote).toBeCloseTo(26.2724, 3)
    expect(custeioProduto(st, prod).linhas[0].unidade).toBe('disco')
  })

  it('auditoria registra todas as operações', async () => {
    const st = await recarregar()
    const acoes = st.auditoria.map((a) => `${a.acao}:${a.entidade}`)
    expect(acoes).toContain('registrar:compras')
    expect(acoes).toContain('nova_versao:fichas_tecnicas')
    expect(acoes).toContain('definir_preco:precos_produto')
  })
})
