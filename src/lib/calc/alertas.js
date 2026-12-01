// Alertas de margem. Nunca altera preço: só informa e sugere.

import { analisarPreco, precoSugerido } from './precificacao.js'
import { variacaoPct } from './numeros.js'

export const NIVEIS = {
  atencao: { rotulo: 'Atenção', ordem: 1 },
  critico: { rotulo: 'Crítico', ordem: 2 },
  prejuizo: { rotulo: 'Prejuízo', ordem: 3 },
}

/**
 * Nível do alerta:
 *  - prejuizo: margem de contribuição < 0 (preço abaixo do custo total aplicável)
 *  - critico:  margem % < margem crítica
 *  - atencao:  margem % < margem mínima
 */
export function nivelMargem({ margemContribuicao, margemPct, margemMinimaPct, margemCriticaPct }) {
  if (margemContribuicao < 0) return 'prejuizo'
  if (margemCriticaPct !== null && margemCriticaPct !== undefined && margemPct < margemCriticaPct) return 'critico'
  if (margemMinimaPct !== null && margemMinimaPct !== undefined && margemPct < margemMinimaPct) return 'atencao'
  return null
}

/**
 * Avalia um produto.
 * produto: { nome, preco, impostosPct, despesasVarPct, fretePorPacote, margemMinimaPct, margemCriticaPct, margemAlvoPct }
 * custoAtual: custo por pacote hoje
 * referencia: { custoPacote, data } = custo vigente quando o preço atual foi definido
 */
export function avaliarProduto(produto, custoAtual, referencia) {
  const params = {
    impostosPct: Number(produto.impostosPct) || 0,
    despesasVarPct: Number(produto.despesasVarPct) || 0,
    fretePorPacote: Number(produto.fretePorPacote) || 0,
  }
  const atual = analisarPreco({ ...params, custoPacote: custoAtual, preco: produto.preco })
  const nivel = nivelMargem({
    margemContribuicao: atual.margemContribuicao,
    margemPct: atual.margemPct,
    margemMinimaPct: produto.margemMinimaPct,
    margemCriticaPct: produto.margemCriticaPct,
  })
  const alvo = produto.margemAlvoPct ?? produto.margemMinimaPct
  const sugerido = alvo !== null && alvo !== undefined ? precoSugerido({ ...params, custoPacote: custoAtual, margemAlvoPct: alvo }) : null

  const mensagens = []
  let anterior = null
  if (referencia && referencia.custoPacote) {
    anterior = analisarPreco({ ...params, custoPacote: referencia.custoPacote, preco: produto.preco })
    const vCusto = variacaoPct(referencia.custoPacote, custoAtual)
    if (vCusto && Math.abs(vCusto) >= 0.01) {
      mensagens.push(`O custo de fabricação ${vCusto > 0 ? 'aumentou' : 'diminuiu'} ${Math.abs(vCusto).toFixed(1).replace('.', ',')}%.`)
    }
    if (anterior.margemPct !== null && Math.abs(anterior.margemPct - atual.margemPct) >= 0.05) {
      mensagens.push(
        `A margem ${atual.margemPct < anterior.margemPct ? 'caiu' : 'subiu'} de ${anterior.margemPct.toFixed(1).replace('.', ',')}% para ${atual.margemPct.toFixed(1).replace('.', ',')}%.`,
      )
    }
  }
  if (nivel) {
    if (nivel === 'prejuizo') mensagens.push('O preço atual está abaixo do custo total aplicável: cada pacote vendido gera prejuízo.')
    else mensagens.push('O preço atual de venda não está mais atingindo a margem desejada.')
    mensagens.push('Recomenda-se revisar o preço de venda.')
  }

  return {
    nivel,
    atual,
    anterior,
    precoSugerido: sugerido,
    variacaoCustoPct: referencia ? variacaoPct(referencia.custoPacote, custoAtual) : null,
    mensagens,
  }
}
