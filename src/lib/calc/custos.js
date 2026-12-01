// Custo de fabricação a partir da ficha técnica.

import { soma } from './numeros.js'

/**
 * Tipos de linha da ficha técnica:
 *  - papel:    { materiaId, pecasPorFolha, pecasPorUnidade=1, desperdicioPct }
 *              folhas por pacote = unidadesPorPacote × pecasPorUnidade ÷ pecasPorFolha
 *  - material: { materiaId, quantidadePorPacote, desperdicioPct }  (na unidade-base)
 *  - custo:    { categoria: 'energia'|'mao_de_obra'|'outros', descricao, valorPorPacote }
 *
 * Desperdício: percentual SOBRE o consumo líquido (total = líquido × (1 + d%)).
 *
 * `custos`: mapa materiaId -> { custoUnitarioBase, origem }
 * `materias`: mapa materiaId -> matéria-prima (para saber tipo/nome/unidade)
 * `ajustes` (opcional, usado pelo simulador): percentuais de aumento por categoria
 *   { papelPct, plasticoPct, outrosMateriaisPct, energiaPct, maoDeObraPct, outrosCustosPct,
 *     desperdicioPct (se informado, substitui o de todas as linhas de material) }
 */
export function custearFicha(ficha, { custos = {}, materias = {}, ajustes = {} } = {}) {
  const upp = Number(ficha.unidadesPorPacote) || 0
  const pendencias = []

  const linhas = (ficha.itens || []).map((linha) => {
    if (linha.tipo === 'custo') {
      const fator = 1 + fatorCusto(linha.categoria, ajustes)
      const valor = (Number(linha.valorPorPacote) || 0) * fator
      return {
        ...linha,
        nome: linha.descricao || rotuloCategoria(linha.categoria),
        quantidadeLiquida: 1,
        quantidadeDesperdicio: 0,
        unidade: 'pacote',
        custoUnitario: valor,
        custoLiquido: valor,
        custoDesperdicio: 0,
        custo: valor,
      }
    }

    const materia = materias[linha.materiaId] || {}
    let liquida
    if (linha.tipo === 'papel') {
      const ppf = Number(linha.pecasPorFolha) || 0
      const ppu = Number(linha.pecasPorUnidade) || 1
      liquida = ppf ? (upp * ppu) / ppf : 0
      if (!ppf) pendencias.push(`Peças por folha não informado (${materia.nome || linha.materiaId})`)
    } else {
      liquida = Number(linha.quantidadePorPacote) || 0
    }
    const despPct = ajustes.desperdicioPct ?? linha.desperdicioPct ?? 0
    const qtdDesp = liquida * ((Number(despPct) || 0) / 100)

    const c = custos[linha.materiaId]
    if (!c) pendencias.push(`Sem compra registrada para ${materia.nome || linha.materiaId}`)
    const unitBase = c ? c.custoUnitarioBase : 0
    const custoUnitario = unitBase * (1 + fatorMateria(materia.tipo, ajustes))

    return {
      ...linha,
      nome: materia.nome || linha.materiaId,
      unidade: materia.unidadeBase || (materia.tipo === 'papel' ? 'folha' : 'un'),
      desperdicioPct: Number(despPct) || 0,
      quantidadeLiquida: liquida,
      quantidadeDesperdicio: qtdDesp,
      custoUnitario,
      custoLiquido: liquida * custoUnitario,
      custoDesperdicio: qtdDesp * custoUnitario,
      custo: (liquida + qtdDesp) * custoUnitario,
      origem: c?.origem || null,
    }
  })

  const materiais = linhas.filter((l) => l.tipo !== 'custo')
  const adicionais = linhas.filter((l) => l.tipo === 'custo')
  const custoPorPacote = soma(linhas, (l) => l.custo)
  return {
    linhas,
    custoMateriais: soma(materiais, (l) => l.custo),
    custoDesperdicio: soma(materiais, (l) => l.custoDesperdicio),
    custoAdicionais: soma(adicionais, (l) => l.custo),
    custoPorPacote,
    custoPorUnidade: upp ? custoPorPacote / upp : null,
    pendencias,
    completo: pendencias.length === 0,
  }
}

function fatorMateria(tipo, a) {
  if (tipo === 'papel') return (Number(a.papelPct) || 0) / 100
  if (tipo === 'plastico') return (Number(a.plasticoPct) || 0) / 100
  if (tipo === 'envelope') return (Number(a.envelopePct) || 0) / 100
  return (Number(a.outrosMateriaisPct) || 0) / 100
}

function fatorCusto(categoria, a) {
  if (categoria === 'energia') return (Number(a.energiaPct) || 0) / 100
  if (categoria === 'mao_de_obra') return (Number(a.maoDeObraPct) || 0) / 100
  return (Number(a.outrosCustosPct) || 0) / 100
}

export function rotuloCategoria(c) {
  return { energia: 'Energia', mao_de_obra: 'Mão de obra', outros: 'Outros custos' }[c] || c
}

/** Custo de produzir N pacotes. */
export function custoProducao(custeio, pacotes) {
  return {
    pacotes,
    custoMateriais: custeio.custoMateriais * pacotes,
    custoDesperdicio: custeio.custoDesperdicio * pacotes,
    custoAdicionais: custeio.custoAdicionais * pacotes,
    custoTotal: custeio.custoPorPacote * pacotes,
    consumo: custeio.linhas
      .filter((l) => l.tipo !== 'custo')
      .map((l) => ({
        materiaId: l.materiaId,
        nome: l.nome,
        unidade: l.unidade,
        quantidade: (l.quantidadeLiquida + l.quantidadeDesperdicio) * pacotes,
      })),
  }
}
