// Testes com valores conhecidos (calculados à mão) — Fase 1.
// Cenário de referência:
//   Papel paraná 80 × 100 cm, 1000 g/m²  -> 0,8 kg por folha
//   Compra: 1000 kg a R$ 5,00/kg + 2000 sacos a R$ 0,10; frete R$ 260
//   Caixa Oitavada Nº30: pacote de 25, 6 peças por folha, 5% de desperdício,
//   1 saco por pacote, energia R$ 0,50, mão de obra R$ 2,00

import { describe, it, expect } from 'vitest'
import { pesoFolhaKg, folhasPorKg, kgParaFolhas, folhasParaKg, custoFolhaDeKg, custoKgDeFolha, pecasPorFolha, folhasParaPacotes, folhasPorTonelada, gramaturaEquivalente, papelValido, unidadesPorToneladaInformadas, areaFolhaM2 } from './papel.js'
import { ratear, calcularCompra, encargo, quantidadeBase } from './compras.js'
import { custearFicha, custoProducao } from './custos.js'
import { analisarPreco, precoSugerido, markupParaMargem } from './precificacao.js'
import { simularCenario, compararCenarios } from './simulador.js'
import { avaliarProduto, nivelMargem } from './alertas.js'
import { linhaDoTempo, serieMensal } from './historico.js'
import { saldos } from './estoque.js'
import { arred, variacaoPct } from './numeros.js'

const papel = { id: 'p', nome: 'Papel Paraná', tipo: 'papel', larguraCm: 80, alturaCm: 100, gramatura: 1000 }
const saco = { id: 's', nome: 'Saco plástico', tipo: 'plastico', unidadeBase: 'un' }
const materias = { p: papel, s: saco }

const compra1 = {
  frete: 260,
  metodoRateio: 'valor',
  itens: [
    { materiaId: 'p', quantidade: 1000, unidade: 'kg', precoUnitario: 5 },
    { materiaId: 's', quantidade: 2000, unidade: 'un', precoUnitario: 0.1 },
  ],
}

const ficha = {
  unidadesPorPacote: 25,
  itens: [
    { tipo: 'papel', materiaId: 'p', pecasPorFolha: 6, pecasPorUnidade: 1, desperdicioPct: 5 },
    { tipo: 'material', materiaId: 's', quantidadePorPacote: 1, desperdicioPct: 0 },
    { tipo: 'custo', categoria: 'energia', valorPorPacote: 0.5 },
    { tipo: 'custo', categoria: 'mao_de_obra', valorPorPacote: 2 },
  ],
}

const produto = { nome: 'Caixa Oitavada Nº30', preco: 43, impostosPct: 6, despesasVarPct: 3, fretePorPacote: 1, margemMinimaPct: 38, margemCriticaPct: 20, margemAlvoPct: 30 }

function custosDe(compra) {
  const r = calcularCompra(compra, materias)
  return Object.fromEntries(r.itens.map((i) => [i.materiaId, { custoUnitarioBase: i.custoUnitarioBase }]))
}

describe('Papel', () => {
  it('peso e folhas por kg', () => {
    expect(pesoFolhaKg(papel)).toBeCloseTo(0.8, 10)
    expect(folhasPorKg(papel)).toBeCloseTo(1.25, 10)
    expect(kgParaFolhas(1000, papel)).toEqual({ exato: 1250, inteiras: 1250 })
    expect(kgParaFolhas(1, papel).inteiras).toBe(1)
    expect(folhasParaKg(1250, papel)).toBeCloseTo(1000, 10)
  })
  it('custo por folha <-> custo por kg', () => {
    expect(custoFolhaDeKg(5, papel)).toBeCloseTo(4, 10)
    expect(custoKgDeFolha(4.2, papel)).toBeCloseTo(5.25, 10)
  })
  it('peças por folha nas duas orientações', () => {
    expect(pecasPorFolha({ folhaL: 80, folhaA: 100, pecaL: 31, pecaA: 31 }).quantidade).toBe(6)
    // 30x45 em 80x100: normal 2x2=4, girada 1x3=3 -> 4
    expect(pecasPorFolha({ folhaL: 80, folhaA: 100, pecaL: 30, pecaA: 45 }).quantidade).toBe(4)
    // 45x30: normal 1x3=3, girada 2x2=4 -> 4 (girada)
    const g = pecasPorFolha({ folhaL: 80, folhaA: 100, pecaL: 45, pecaA: 30 })
    expect(g).toMatchObject({ quantidade: 4, orientacao: 'girada' })
    expect(pecasPorFolha({ folhaL: 80, folhaA: 100, pecaL: 31, pecaA: 31, refileCm: 5 }).quantidade).toBe(4)
  })
  it('folhas por pacote e para N pacotes', () => {
    const r = folhasParaPacotes({ pacotes: 1, unidadesPorPacote: 25, pecasPorFolha: 6, desperdicioPct: 5 })
    expect(r.liquidas).toBeCloseTo(4.166667, 5)
    expect(r.total).toBeCloseTo(4.375, 10)
    const r100 = folhasParaPacotes({ pacotes: 100, unidadesPorPacote: 25, pecasPorFolha: 6, desperdicioPct: 5 })
    expect(r100.total).toBeCloseTo(437.5, 8)
    expect(r100.comprar).toBe(438)
  })
})

describe('Compras e rateio', () => {
  it('rateio de frete por valor fecha exato', () => {
    const r = calcularCompra(compra1, materias)
    const [p, s] = r.itens
    expect(p.rateio.frete).toBe(250)
    expect(s.rateio.frete).toBe(10)
    expect(p.custoTotal).toBe(5250)
    expect(p.quantidadeBase).toBeCloseTo(1250, 10)
    expect(p.custoUnitarioBase).toBeCloseTo(4.2, 10) // por folha
    expect(p.custoPorKg).toBeCloseTo(5.25, 10)
    expect(s.custoUnitarioBase).toBeCloseTo(0.105, 10)
    expect(r.valorTotal).toBeCloseTo(5460, 10)
  })
  it('rateio por peso e sobra de centavos no último item', () => {
    const r = ratear(
      [
        { valorMercadoria: 5000, pesoKg: 1000 },
        { valorMercadoria: 200, pesoKg: 10 },
      ],
      { frete: 260, metodo: 'peso' },
    )
    expect(r[0].rateio.frete).toBe(257.43)
    expect(r[1].rateio.frete).toBe(2.57)
    const tres = ratear([{ valorMercadoria: 1 }, { valorMercadoria: 1 }, { valorMercadoria: 1 }], { frete: 100 })
    expect(tres.map((i) => i.rateio.frete)).toEqual([33.33, 33.33, 33.34])
  })
  it('desconto e outras despesas entram no custo', () => {
    const r = calcularCompra({ frete: 0, outrasDespesas: 50, desconto: 100, itens: [{ materiaId: 'p', quantidade: 1000, unidade: 'kg', precoUnitario: 5 }] }, materias)
    expect(r.itens[0].custoTotal).toBe(4950)
    expect(r.itens[0].custoPorKg).toBeCloseTo(4.95, 10)
  })
  it('papel comprado em folhas', () => {
    const r = calcularCompra({ itens: [{ materiaId: 'p', quantidade: 500, unidade: 'folha', precoUnitario: 4 }] }, materias)
    expect(r.itens[0].pesoKg).toBeCloseTo(400, 10)
    expect(r.itens[0].custoPorKg).toBeCloseTo(5, 10)
  })
})

describe('Custo de fabricação', () => {
  const c = custearFicha(ficha, { custos: custosDe(compra1), materias })
  it('custo de cada componente', () => {
    const [lp, ls, le, lm] = c.linhas
    expect(lp.quantidadeLiquida + lp.quantidadeDesperdicio).toBeCloseTo(4.375, 10)
    expect(lp.custoLiquido).toBeCloseTo(17.5, 10)
    expect(lp.custoDesperdicio).toBeCloseTo(0.875, 10)
    expect(lp.custo).toBeCloseTo(18.375, 10)
    expect(ls.custo).toBeCloseTo(0.105, 10)
    expect(le.custo).toBe(0.5)
    expect(lm.custo).toBe(2)
  })
  it('custo total por pacote e por unidade', () => {
    expect(c.custoPorPacote).toBeCloseTo(20.98, 10)
    expect(c.custoDesperdicio).toBeCloseTo(0.875, 10)
    expect(c.custoPorUnidade).toBeCloseTo(0.8392, 10)
    expect(c.completo).toBe(true)
  })
  it('custo de produção de 100 pacotes e consumo', () => {
    const p = custoProducao(c, 100)
    expect(p.custoTotal).toBeCloseTo(2098, 8)
    expect(p.consumo.find((x) => x.materiaId === 'p').quantidade).toBeCloseTo(437.5, 8)
  })
  it('sinaliza matéria-prima sem compra', () => {
    const r = custearFicha(ficha, { custos: {}, materias })
    expect(r.completo).toBe(false)
    expect(r.pendencias.length).toBe(2)
  })
})

describe('Precificação', () => {
  const a = analisarPreco({ custoPacote: 20.98, preco: 43, impostosPct: 6, despesasVarPct: 3, fretePorPacote: 1 })
  it('margem, markup e custo total aplicável', () => {
    expect(a.impostos).toBeCloseTo(2.58, 10)
    expect(a.despesasVar).toBeCloseTo(2.29, 10)
    expect(a.custoTotalAplicavel).toBeCloseTo(25.85, 10)
    expect(a.margemContribuicao).toBeCloseTo(17.15, 10)
    expect(a.margemPct).toBeCloseTo(39.883721, 5)
    expect(a.markup).toBeCloseTo(2.049571, 5)
  })
  it('preço sugerido atinge exatamente a margem', () => {
    const p = precoSugerido({ custoPacote: 20.98, margemAlvoPct: 30, impostosPct: 6, despesasVarPct: 3, fretePorPacote: 1 })
    expect(p).toBeCloseTo(36.032787, 5)
    const v = analisarPreco({ custoPacote: 20.98, preco: p, impostosPct: 6, despesasVarPct: 3, fretePorPacote: 1 })
    expect(v.margemPct).toBeCloseTo(30, 8)
    expect(markupParaMargem({ margemAlvoPct: 30, impostosPct: 6, despesasVarPct: 3 })).toBeCloseTo(1 / 0.61, 10)
  })
  it('margem impossível retorna null', () => {
    expect(precoSugerido({ custoPacote: 10, margemAlvoPct: 95, impostosPct: 6 })).toBeNull()
  })
  it('desconto reduz o preço líquido', () => {
    const d = analisarPreco({ custoPacote: 20.98, preco: 43, impostosPct: 6, despesasVarPct: 3, fretePorPacote: 1, descontoPct: 10 })
    expect(d.precoLiquido).toBeCloseTo(38.7, 10)
    expect(d.margemContribuicao).toBeCloseTo(38.7 - 20.98 - 2.322 - (1.161 + 1), 10)
  })
})

describe('Simulador', () => {
  const base = { custoPacote: 20.98, impostosPct: 6, despesasVarPct: 3, fretePorPacote: 1 }
  it('lucro de 100 pacotes', () => {
    const r = simularCenario({ ...base, quantidade: 100, preco: 43, despesasFixas: 500 })
    expect(r.faturamento).toBeCloseTo(4300, 8)
    expect(r.impostos).toBeCloseTo(258, 8)
    expect(r.custoProducao).toBeCloseTo(2098, 8)
    expect(r.lucroBruto).toBeCloseTo(1944, 8)
    expect(r.despesasVariaveis).toBeCloseTo(229, 8)
    expect(r.margemContribuicao).toBeCloseTo(1715, 8)
    expect(r.lucroLiquido).toBeCloseTo(1215, 8)
    expect(r.margemLucroPct).toBeCloseTo(28.255814, 5)
    expect(r.pontoEquilibrio).toBe(30)
  })
  it('lucro de diferentes quantidades e comparação', () => {
    const cen = [
      simularCenario({ ...base, quantidade: 100, preco: 40 }),
      simularCenario({ ...base, quantidade: 500, preco: 43 }),
      simularCenario({ ...base, quantidade: 1000, preco: 30 }),
    ]
    expect(cen[1].lucroLiquido).toBeCloseTo(500 * 17.15, 6)
    // 1000 × 30: MC unit = 30 − 20,98 − 1,8 − 0,9 − 1 = 5,32
    expect(cen[2].lucroLiquido).toBeCloseTo(5320, 6)
    const c = compararCenarios(cen)
    expect(c.maiorFaturamento).toBe(2) // 30.000 > 21.500, mas lucra menos
    expect(c.maiorLucro).toBe(1)
    expect(c.melhorMargem).toBe(1)
    // Mesmo preço = mesma margem: empate, nenhum destacado
    const iguais = [simularCenario({ ...base, quantidade: 100, preco: 43 }), simularCenario({ ...base, quantidade: 500, preco: 43 })]
    expect(compararCenarios(iguais).melhorMargem).toBe(-1)
    expect(compararCenarios(iguais).maiorLucro).toBe(1)
  })
  it('ajustes de custo (papel +10%, desperdício 10%) não mexem nos dados reais', () => {
    const custos = custosDe(compra1)
    const antes = JSON.stringify(custos)
    const c = custearFicha(ficha, { custos, materias, ajustes: { papelPct: 10, desperdicioPct: 10 } })
    // papel: 25/6 × 1,10 folhas × 4,62 = 21,175
    expect(c.linhas[0].custo).toBeCloseTo(21.175, 8)
    expect(JSON.stringify(custos)).toBe(antes)
  })
})

describe('Atualização de custos após nova compra e alertas', () => {
  const compra2 = { frete: 0, itens: [{ materiaId: 'p', quantidade: 1000, unidade: 'kg', precoUnitario: 5.5 }] }
  const custosAntes = custosDe(compra1)
  const custosDepois = { ...custosAntes, ...custosDe(compra2) }
  const cA = custearFicha(ficha, { custos: custosAntes, materias }).custoPorPacote
  const cD = custearFicha(ficha, { custos: custosDepois, materias }).custoPorPacote

  it('novo custo por pacote', () => {
    expect(custosDepois.p.custoUnitarioBase).toBeCloseTo(4.4, 10)
    expect(cD).toBeCloseTo(21.855, 10)
    expect(variacaoPct(cA, cD)).toBeCloseTo(4.170638, 5)
  })
  it('alerta de atenção com mensagens', () => {
    const semAlerta = avaliarProduto(produto, cA, { custoPacote: cA })
    expect(semAlerta.nivel).toBeNull()
    const a = avaliarProduto(produto, cD, { custoPacote: cA })
    expect(a.nivel).toBe('atencao')
    expect(a.atual.margemPct).toBeCloseTo(37.848837, 5)
    expect(a.mensagens[0]).toBe('O custo de fabricação aumentou 4,2%.')
    expect(a.mensagens[1]).toBe('A margem caiu de 39,9% para 37,8%.')
    // preço para 30% de margem com custo 21,855: (21,855+1)/0,61
    expect(a.precoSugerido).toBeCloseTo(22.855 / 0.61, 8)
  })
  it('níveis crítico e prejuízo', () => {
    expect(nivelMargem({ margemContribuicao: 1, margemPct: 10, margemMinimaPct: 38, margemCriticaPct: 20 })).toBe('critico')
    expect(nivelMargem({ margemContribuicao: -0.01, margemPct: -1, margemMinimaPct: 38, margemCriticaPct: 20 })).toBe('prejuizo')
    expect(avaliarProduto({ ...produto, preco: 22 }, cD, null).nivel).toBe('prejuizo')
  })
})

describe('Histórico e estoque', () => {
  it('linha do tempo com variação', () => {
    const t = linhaDoTempo([
      { data: '2026-11-10', custoUnitarioBase: 4.4 },
      { data: '2026-10-01', custoUnitarioBase: 4.2 },
      { data: '2026-11-20', custoUnitarioBase: 4.4 },
    ])
    expect(t.map((x) => x.data)).toEqual(['2026-10-01', '2026-11-10', '2026-11-20'])
    expect(t[1].variacaoPct).toBeCloseTo(4.761905, 5)
    expect(t[2].mudouPreco).toBe(false)
  })
  it('série mensal ponderada', () => {
    const s = serieMensal([
      { data: '2026-11-01', custoUnitarioBase: 4, quantidadeBase: 100 },
      { data: '2026-11-15', custoUnitarioBase: 5, quantidadeBase: 300 },
    ])
    expect(s).toEqual([{ mes: '2026-11', valor: 4.75 }])
  })
  it('saldo a partir de movimentações', () => {
    expect(saldos([{ materiaId: 'p', quantidade: 1250 }, { materiaId: 'p', quantidade: -437.5 }, { materiaId: 'p', quantidade: -10 }]).p).toBeCloseTo(802.5, 10)
  })
  it('arredondamento correto', () => {
    expect(arred(1.005, 2)).toBe(1.01)
    expect(arred(2.675, 2)).toBe(2.68)
  })
})

describe('Papel por espessura / folhas por tonelada, com frete e IPI por kg ou tonelada', () => {
  // Papel Paraná 1,5 mm, 80×100 cm, fornecedor informa 1100 folhas por tonelada
  const parana = { id: 'pp', nome: 'Paraná 1,5mm', tipo: 'papel', larguraCm: 80, alturaCm: 100, espessuraMm: 1.5, folhasPorTonelada: 1100 }
  const mats = { pp: parana }

  it('peso da folha e conversões a partir de folhas por tonelada', () => {
    expect(pesoFolhaKg(parana)).toBeCloseTo(1000 / 1100, 12) // 0,90909 kg
    expect(folhasPorTonelada(parana)).toBeCloseTo(1100, 10)
    expect(gramaturaEquivalente(parana)).toBeCloseTo(1136.3636, 3) // 909,09 g ÷ 0,8 m²
    expect(kgParaFolhas(2000, parana).inteiras).toBe(2200)
    expect(papelValido(parana)).toBe(true)
    expect(papelValido({ larguraCm: 80, alturaCm: 100 })).toBe(false)
  })

  it('2 t a R$ 5.800/t + frete R$ 250/t + IPI R$ 0,15/kg', () => {
    const r = calcularCompra({ itens: [{ materiaId: 'pp', quantidade: 2, unidade: 't', precoUnitario: 5800, freteValor: 250, freteForma: 't', ipiValor: 0.15, ipiForma: 'kg' }] }, mats)
    const it = r.itens[0]
    expect(it.pesoKg).toBe(2000)
    expect(it.quantidadeBase).toBeCloseTo(2200, 8)
    expect(it.valorMercadoria).toBe(11600)
    expect(it.freteItem).toBeCloseTo(500, 10)
    expect(it.ipiItem).toBeCloseTo(300, 10)
    expect(it.custoTotal).toBeCloseTo(12400, 8)
    expect(it.custoPorKg).toBeCloseTo(6.2, 10)
    expect(it.custoPorTonelada).toBeCloseTo(6200, 8)
    expect(it.custoUnitarioBase).toBeCloseTo(12400 / 2200, 10) // R$ 5,6364 por folha
  })

  it('preço por kg, frete por kg, IPI em % e frete da nota rateado', () => {
    const r = calcularCompra({ frete: 100, itens: [{ materiaId: 'pp', quantidade: 1000, unidade: 'kg', precoUnitario: 6, freteValor: 0.2, freteForma: 'kg', ipiValor: 5, ipiForma: '%' }] }, mats)
    const it = r.itens[0]
    // 6000 + 200 frete + 300 IPI (5% de 6000) + 100 frete da nota
    expect(it.custoTotal).toBeCloseTo(6600, 8)
    expect(it.custoPorKg).toBeCloseTo(6.6, 10)
    expect(it.custoUnitarioBase).toBeCloseTo(6600 / 1100, 10)
  })

  it('encargo: todas as formas de cobrança', () => {
    const b = { pesoKg: 2500, valorMercadoria: 10000 }
    expect(encargo(0.1, 'kg', b)).toBeCloseTo(250, 10)
    expect(encargo(80, 't', b)).toBeCloseTo(200, 10)
    expect(encargo(10, '%', b)).toBeCloseTo(1000, 10)
    expect(encargo(123, 'total', b)).toBe(123)
    expect(encargo('', 'kg', b)).toBe(0)
  })
})

describe('Papel 110 em discos: 1 t = 100 pacotes × 121 discos', () => {
  const disco = { id: 'd', nome: 'Papel Paraná 110', tipo: 'papel', unidadeBase: 'disco', pacotesPorTonelada: 100, unidadesPorPacote: 121, folhasPorTonelada: 12100 }
  const mats = { d: disco }
  it('unidades por tonelada e peso do disco', () => {
    expect(unidadesPorToneladaInformadas(disco)).toBe(12100)
    expect(pesoFolhaKg(disco)).toBeCloseTo(1000 / 12100, 12)
    expect(papelValido(disco)).toBe(true)
  })
  it('1 t a R$ 6.019,20 + IPI R$ 117,37/t + frete R$ 717/t', () => {
    const r = calcularCompra({ itens: [{ materiaId: 'd', quantidade: 1, unidade: 't', precoUnitario: 6019.2, ipiValor: 117.37, ipiForma: 't', freteValor: 717, freteForma: 't' }] }, mats)
    const it = r.itens[0]
    expect(it.custoTotal).toBeCloseTo(6853.57, 8)
    expect(it.quantidadeBase).toBeCloseTo(12100, 8)
    expect(it.custoUnitarioBase).toBeCloseTo(6853.57 / 12100, 10) // R$ 0,5664 por disco
    expect(it.custoPorPacote).toBeCloseTo(68.5357, 8)
    expect(it.custoPorKg).toBeCloseTo(6.85357, 8)
    expect(it.custoPorTonelada).toBeCloseTo(6853.57, 6)
  })
  it('compra em pacotes dá o mesmo custo por disco', () => {
    const r = calcularCompra({ itens: [{ materiaId: 'd', quantidade: 100, unidade: 'pacote', precoUnitario: 60.192, ipiValor: 117.37, ipiForma: 't', freteValor: 717, freteForma: 't' }] }, mats)
    expect(r.itens[0].pesoKg).toBeCloseTo(1000, 8)
    expect(r.itens[0].custoUnitarioBase).toBeCloseTo(6853.57 / 12100, 10)
  })
  it('área do disco pelo diâmetro', () => {
    expect(areaFolhaM2({ diametroCm: 40 })).toBeCloseTo(Math.PI * 0.04, 10)
  })
})

describe('resultadoVenda (produto: custo, adicionais e preço)', () => {
  it('custo 26,30 + plástico 0,60 + tinta 0,40, vendendo a 48', async () => {
    const { resultadoVenda } = await import('./precificacao.js')
    const r = resultadoVenda({ custoBase: 26.3, adicionais: [{ descricao: 'Plástico', valor: 0.6 }, { descricao: 'Tinta', valor: 0.4 }], preco: 48, margemAlvoPct: 35 })
    expect(r.custoReal).toBeCloseTo(27.3, 6)
    expect(r.lucroBruto).toBeCloseTo(20.7, 6)
    expect(r.margemLiquidaPct).toBeCloseTo(43.125, 6)
    expect(r.markup).toBeCloseTo(48 / 27.3, 6)
    expect(r.precoSugerido).toBeCloseTo(42, 6)
  })
  it('desconta impostos e despesas do lucro líquido', async () => {
    const { resultadoVenda } = await import('./precificacao.js')
    const r = resultadoVenda({ custoBase: 27.3, preco: 48, impostosPct: 6, despesasVarPct: 2, fretePorPacote: 1 })
    expect(r.lucroLiquido).toBeCloseTo(48 - 27.3 - 2.88 - 0.96 - 1, 6)
    expect(r.precoMinimo).toBeCloseTo(28.3 / 0.92, 6)
  })
})

describe('compra em pacote de insumo que não é papel', () => {
  it('envelope: 100 pacotes de 500 un por R$ 4.980', () => {
    const env = { tipo: 'outro', unidadeBase: 'un', unidadesPorPacote: 500 }
    const { base } = quantidadeBase({ quantidade: 100, unidade: 'pacote', fator: 1 }, env)
    expect(base).toBe(50000)
  })
})
