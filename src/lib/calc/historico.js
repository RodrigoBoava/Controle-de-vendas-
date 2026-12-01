// Histórico de custos das matérias-primas.

import { variacaoPct } from './numeros.js'

/**
 * Recebe os itens de compra (já calculados) de UMA matéria-prima e devolve
 * em ordem cronológica, cada um comparado com a compra anterior.
 * Cada item: { data, fornecedorNome, custoUnitarioBase, custoPorKg, ... }
 */
export function linhaDoTempo(itens) {
  const ordenados = [...itens].sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : (a.criadoEm || '').localeCompare(b.criadoEm || '')))
  return ordenados.map((it, i) => {
    const ant = i > 0 ? ordenados[i - 1] : null
    return {
      ...it,
      anterior: ant,
      variacaoPct: ant ? variacaoPct(ant.custoUnitarioBase, it.custoUnitarioBase) : null,
      mudouPreco: ant ? Math.abs(ant.custoUnitarioBase - it.custoUnitarioBase) > 1e-9 : false,
    }
  })
}

/** Série mensal (YYYY-MM): custo médio ponderado pela quantidade no mês. */
export function serieMensal(itens, campo = 'custoUnitarioBase') {
  const meses = {}
  for (const it of itens) {
    const m = String(it.data).slice(0, 7)
    const peso = it.campoPeso ?? it.quantidadeBase ?? 1
    meses[m] ??= { mes: m, soma: 0, peso: 0 }
    if (it[campo] === null || it[campo] === undefined) continue
    meses[m].soma += it[campo] * peso
    meses[m].peso += peso
  }
  return Object.values(meses)
    .sort((a, b) => a.mes.localeCompare(b.mes))
    .map((m) => ({ mes: m.mes, valor: m.peso ? m.soma / m.peso : null }))
}
