// Compras: rateio de frete/despesas e custo efetivo de cada item.

import { arred, soma } from './numeros.js'
import { pesoFolhaKg } from './papel.js'

/**
 * Normaliza a quantidade de um item para a unidade-base da matéria-prima
 * e calcula o peso (kg) quando possível.
 *
 * Papel: unidade-base = folha ou disco. Pode ser comprado em 'kg', 't' (tonelada),
 * 'pacote' (quando a matéria-prima tem unidades por pacote) ou na própria unidade-base.
 * Outros: unidade-base própria (un, kg, m...). `fator` converte a unidade
 * de compra para a base (ex.: caixa com 100 un -> fator 100).
 */
export function quantidadeBase(item, materia) {
  const q = Number(item.quantidade) || 0
  if (materia.tipo === 'papel') {
    const pf = pesoFolhaKg(materia)
    if (item.unidade === 'kg') return { base: q / pf, pesoKg: q }
    if (item.unidade === 't') return { base: (q * 1000) / pf, pesoKg: q * 1000 }
    if (item.unidade === 'pacote') {
      const upp = Number(materia.unidadesPorPacote) || 0
      return { base: q * upp, pesoKg: q * upp * pf }
    }
    return { base: q, pesoKg: q * pf }
  }
  const upp = Number(materia.unidadesPorPacote) || 0
  const fator = item.unidade === 'pacote' && upp > 0 ? upp : Number(item.fator) || 1
  const base = q * fator
  const pesoKg = materia.unidadeBase === 'kg' ? base : (Number(item.pesoKg) || 0)
  return { base, pesoKg }
}

/**
 * Valor de um encargo do item (frete ou IPI) conforme a forma de cobrança:
 *   'kg'    -> valor × peso em kg
 *   't'     -> valor × peso em toneladas
 *   '%'     -> valor% × valor da mercadoria
 *   'total' -> o próprio valor (R$ para o item inteiro)
 */
export function encargo(valor, forma, { pesoKg = 0, valorMercadoria = 0 } = {}) {
  const v = Number(valor) || 0
  if (!v) return 0
  if (forma === 'kg') return v * pesoKg
  if (forma === 't') return (v * pesoKg) / 1000
  if (forma === '%') return (v / 100) * valorMercadoria
  return v
}

/**
 * Rateia frete, outras despesas e desconto da nota entre os itens.
 * metodo: 'valor' (proporcional ao valor da mercadoria) ou 'peso'.
 * O último item recebe a sobra de centavos para que a soma feche exata.
 */
export function ratear(itens, { frete = 0, outrasDespesas = 0, desconto = 0, metodo = 'valor' } = {}) {
  const chave = metodo === 'peso' ? (i) => i.pesoKg : (i) => i.valorMercadoria
  let total = soma(itens, chave)
  // Se não houver peso informado, cai para rateio por valor.
  let usar = chave
  if (!total && metodo === 'peso') {
    usar = (i) => i.valorMercadoria
    total = soma(itens, usar)
  }
  const extras = { frete, outrasDespesas, desconto }
  const acumulado = { frete: 0, outrasDespesas: 0, desconto: 0 }

  return itens.map((item, idx) => {
    const ultimo = idx === itens.length - 1
    const prop = total ? usar(item) / total : 1 / itens.length
    const parte = {}
    for (const k of Object.keys(extras)) {
      parte[k] = ultimo ? arred(extras[k] - acumulado[k], 2) : arred(extras[k] * prop, 2)
      acumulado[k] = arred(acumulado[k] + parte[k], 2)
    }
    const custoTotal = item.valorMercadoria + (item.freteItem || 0) + (item.ipiItem || 0) + parte.frete + parte.outrasDespesas - parte.desconto
    return { ...item, proporcao: prop, rateio: parte, custoTotal }
  })
}

/**
 * Calcula todos os custos efetivos de uma compra.
 * compra = { frete, outrasDespesas, desconto, metodoRateio, itens: [...] }
 * item    = { materiaId, quantidade, unidade, precoUnitario, fator,
 *             freteValor, freteForma ('kg'|'t'|'total'), ipiValor, ipiForma ('%'|'kg'|'t'|'total') }
 *   - precoUnitario é por unidade de compra (por kg, por tonelada, por folha...)
 *   - frete/IPI do item somam ao frete/despesas da nota (que são rateados)
 * materias = mapa id -> matéria-prima
 */
export function calcularCompra(compra, materias) {
  const base = compra.itens.map((it) => {
    const materia = materias[it.materiaId]
    if (!materia) throw new Error(`Matéria-prima ${it.materiaId} não encontrada`)
    const { base, pesoKg } = quantidadeBase(it, materia)
    const valorMercadoria = (Number(it.quantidade) || 0) * (Number(it.precoUnitario) || 0)
    const freteItem = encargo(it.freteValor, it.freteForma, { pesoKg, valorMercadoria })
    const ipiItem = encargo(it.ipiValor, it.ipiForma, { pesoKg, valorMercadoria })
    return { ...it, materia, quantidadeBase: base, pesoKg, valorMercadoria, freteItem, ipiItem }
  })
  const rateados = ratear(base, {
    frete: Number(compra.frete) || 0,
    outrasDespesas: Number(compra.outrasDespesas) || 0,
    desconto: Number(compra.desconto) || 0,
    metodo: compra.metodoRateio || 'valor',
  })
  const itens = rateados.map((it) => ({
    ...it,
    custoUnitarioBase: it.quantidadeBase ? it.custoTotal / it.quantidadeBase : 0,
    custoPorKg: it.pesoKg ? it.custoTotal / it.pesoKg : null,
    custoPorTonelada: it.pesoKg ? (it.custoTotal / it.pesoKg) * 1000 : null,
    custoPorPacote: Number(it.materia.unidadesPorPacote) > 0 && it.quantidadeBase ? (it.custoTotal / it.quantidadeBase) * Number(it.materia.unidadesPorPacote) : null,
  }))
  return {
    itens,
    valorMercadoria: soma(itens, (i) => i.valorMercadoria),
    valorTotal: soma(itens, (i) => i.custoTotal),
  }
}
