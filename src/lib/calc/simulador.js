// Simulador de cenários — NÃO grava nada, só calcula.

import { analisarPreco } from './precificacao.js'

/**
 * Totais de um cenário de venda.
 *   faturamento          = qtd × preço líquido
 *   impostos             = faturamento × impostos%
 *   custo de produção    = qtd × custo por pacote
 *   lucro bruto          = faturamento − impostos − custo de produção
 *   despesas variáveis   = faturamento × despesasVar% + qtd × frete
 *   margem de contribuição = lucro bruto − despesas variáveis
 *   lucro líquido        = margem de contribuição − despesas fixas informadas
 *   margem de lucro %    = lucro líquido ÷ faturamento
 */
export function simularCenario({ quantidade, preco, custoPacote, impostosPct = 0, despesasVarPct = 0, fretePorPacote = 0, descontoPct = 0, despesasFixas = 0 }) {
  const u = analisarPreco({ custoPacote, preco, impostosPct, despesasVarPct, fretePorPacote, descontoPct })
  const q = Number(quantidade) || 0
  const faturamento = q * u.precoLiquido
  const impostos = q * u.impostos
  const custoProducao = q * custoPacote
  const lucroBruto = faturamento - impostos - custoProducao
  const despesasVariaveis = q * u.despesasVar
  const margemContribuicao = lucroBruto - despesasVariaveis
  const lucroLiquido = margemContribuicao - (Number(despesasFixas) || 0)
  return {
    quantidade: q,
    preco,
    precoLiquido: u.precoLiquido,
    custoPacote,
    faturamento,
    impostos,
    custoProducao,
    lucroBruto,
    despesasVariaveis,
    margemContribuicao,
    margemContribuicaoPct: faturamento ? (margemContribuicao / faturamento) * 100 : null,
    despesasFixas: Number(despesasFixas) || 0,
    lucroLiquido,
    margemLucroPct: faturamento ? (lucroLiquido / faturamento) * 100 : null,
    // Ponto de equilíbrio em pacotes para cobrir as despesas fixas
    pontoEquilibrio: u.margemContribuicao > 0 ? Math.ceil((Number(despesasFixas) || 0) / u.margemContribuicao) : null,
  }
}

/** Indica o melhor cenário por faturamento, lucro líquido e margem %.
 *  Retorna -1 quando há empate no primeiro lugar (nenhum é "o melhor"). */
export function compararCenarios(resultados) {
  const melhor = (campo) => {
    let idx = -1
    resultados.forEach((r, i) => {
      if (r[campo] === null || r[campo] === undefined) return
      if (idx === -1 || r[campo] > resultados[idx][campo]) idx = i
    })
    if (idx === -1) return -1
    const empate = resultados.filter((r) => Math.abs(r[campo] - resultados[idx][campo]) < 1e-9).length > 1
    return empate ? -1 : idx
  }
  return {
    maiorFaturamento: melhor('faturamento'),
    maiorLucro: melhor('lucroLiquido'),
    melhorMargem: melhor('margemLucroPct'),
  }
}
