// Precificação, margens e markup — tudo por pacote.
//
// Definições usadas em todo o sistema:
//   preço líquido        = preço × (1 − desconto%)
//   impostos             = preço líquido × impostos%
//   despesas variáveis   = preço líquido × despesasVar% + frete por pacote
//   custo total aplicável= custo de produção + impostos + despesas variáveis
//   margem de contribuição (R$) = preço líquido − custo total aplicável
//   margem %             = margem de contribuição ÷ preço líquido
//   markup               = preço ÷ custo de produção (multiplicador)
//   preço sugerido p/ margem m = (custo + frete) ÷ (1 − impostos% − despesasVar% − m)

export function analisarPreco({ custoPacote, preco, impostosPct = 0, despesasVarPct = 0, fretePorPacote = 0, descontoPct = 0 }) {
  const precoLiquido = preco * (1 - descontoPct / 100)
  const impostos = precoLiquido * (impostosPct / 100)
  const despesasVar = precoLiquido * (despesasVarPct / 100) + fretePorPacote
  const custoTotalAplicavel = custoPacote + impostos + despesasVar
  const margemContribuicao = precoLiquido - custoTotalAplicavel
  return {
    preco,
    precoLiquido,
    impostos,
    despesasVar,
    custoPacote,
    custoTotalAplicavel,
    lucroBruto: precoLiquido - impostos - custoPacote,
    margemContribuicao,
    margemPct: precoLiquido ? (margemContribuicao / precoLiquido) * 100 : null,
    markup: custoPacote ? preco / custoPacote : null,
  }
}

/** Retorna null quando a margem desejada é impossível (impostos+despesas+margem ≥ 100%). */
export function precoSugerido({ custoPacote, margemAlvoPct, impostosPct = 0, despesasVarPct = 0, fretePorPacote = 0 }) {
  const divisor = 1 - (impostosPct + despesasVarPct + margemAlvoPct) / 100
  if (divisor <= 0) return null
  return (custoPacote + fretePorPacote) / divisor
}

/** Markup multiplicador sobre o custo (sem frete) para atingir a margem. */
export function markupParaMargem({ margemAlvoPct, impostosPct = 0, despesasVarPct = 0 }) {
  const divisor = 1 - (impostosPct + despesasVarPct + margemAlvoPct) / 100
  if (divisor <= 0) return null
  return 1 / divisor
}

/** Soma dos custos adicionais (plástico, tinta, etc.), em R$ por pacote. */
export function somaAdicionais(adicionais = []) {
  return (adicionais || []).reduce((s, a) => s + (Number(a?.valor) || 0), 0)
}

/**
 * Resultado de venda de um produto (tudo por pacote).
 *   custo real        = custo base + custos adicionais
 *   lucro bruto       = preço − custo real
 *   impostos          = preço × impostos%
 *   despesas          = preço × despesasVar% + frete por pacote
 *   lucro líquido     = lucro bruto − impostos − despesas
 *   margem bruta %    = lucro bruto ÷ preço
 *   margem líquida %  = lucro líquido ÷ preço
 *   markup            = preço ÷ custo real (multiplicador)  e  lucro bruto ÷ custo real (%)
 *   preço mínimo      = preço em que o lucro líquido é zero
 *   preço sugerido    = preço que dá a margem líquida desejada
 */
export function resultadoVenda({ custoBase = 0, adicionais = [], preco = 0, impostosPct = 0, despesasVarPct = 0, fretePorPacote = 0, margemAlvoPct = null }) {
  const base = Number(custoBase) || 0
  const p = Number(preco) || 0
  const imp = Number(impostosPct) || 0
  const desp = Number(despesasVarPct) || 0
  const frete = Number(fretePorPacote) || 0
  const custoAdicionais = somaAdicionais(adicionais)
  const custoReal = base + custoAdicionais
  const impostos = p * (imp / 100)
  const despesas = p * (desp / 100) + frete
  const lucroBruto = p - custoReal
  const lucroLiquido = lucroBruto - impostos - despesas
  const divisor = 1 - (imp + desp) / 100
  const alvo = margemAlvoPct === null || margemAlvoPct === '' ? null : Number(margemAlvoPct)
  const divisorAlvo = alvo === null ? 0 : divisor - alvo / 100
  return {
    custoBase: base,
    custoAdicionais,
    custoReal,
    preco: p,
    impostos,
    despesas,
    lucroBruto,
    lucroLiquido,
    margemBrutaPct: p ? (lucroBruto / p) * 100 : null,
    margemLiquidaPct: p ? (lucroLiquido / p) * 100 : null,
    markup: custoReal ? p / custoReal : null,
    markupPct: custoReal ? (lucroBruto / custoReal) * 100 : null,
    custoSobrePrecoPct: p ? (custoReal / p) * 100 : null,
    precoMinimo: divisor > 0 ? (custoReal + frete) / divisor : null,
    precoSugerido: divisorAlvo > 0 ? (custoReal + frete) / divisorAlvo : null,
  }
}
