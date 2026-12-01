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
