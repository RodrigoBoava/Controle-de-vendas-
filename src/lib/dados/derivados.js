// Valores derivados do histórico. Nada aqui é gravado: tudo é recalculado
// a partir dos registros, o que garante rastreabilidade (cada número tem origem).

import { custearFicha } from '../calc/custos.js'
import { avaliarProduto, NIVEIS } from '../calc/alertas.js'
import { analisarPreco, resultadoVenda } from '../calc/precificacao.js'
import { saldos } from '../calc/estoque.js'
import { statusPagamento } from '../calc/vendas.js'
import { hojeISO } from '../formato.js'

export const VAZIO = {
  fornecedores: [],
  materias_primas: [],
  produtos: [],
  configuracoes: [],
  compras: [],
  compra_itens: [],
  fichas_tecnicas: [],
  precos_produto: [],
  producoes: [],
  perdas: [],
  movimentos_estoque: [],
  estornos: [],
  auditoria: [],
  clientes: [],
  vendas: [],
  venda_itens: [],
  recebimentos: [],
}

const ordem = (r) => `${r.data || ''}|${r.criadoEm || ''}`
export const porId = (lista) => Object.fromEntries((lista || []).map((x) => [x.id, x]))

export function estornados(state) {
  return new Set(state.estornos.map((e) => `${e.entidade}:${e.entidadeId}`))
}

export function estaEstornado(state, entidade, id) {
  return state.estornos.some((e) => e.entidade === entidade && e.entidadeId === id)
}

/** Itens de compra válidos (compra não estornada) com dados da nota, em ordem cronológica. */
export function itensCompra(state) {
  const est = estornados(state)
  const compras = porId(state.compras)
  const forn = porId(state.fornecedores)
  return state.compra_itens
    .filter((i) => compras[i.compraId] && !est.has(`compras:${i.compraId}`))
    .map((i) => {
      const c = compras[i.compraId]
      return {
        ...i,
        data: c.data,
        criadoEm: c.criadoEm,
        numeroNf: c.numeroNf,
        fornecedorId: c.fornecedorId,
        fornecedorNome: forn[c.fornecedorId]?.nome || '—',
      }
    })
    .sort((a, b) => ordem(a).localeCompare(ordem(b)))
}

/**
 * Custo vigente de cada matéria-prima = custo efetivo da compra mais recente.
 * `antesDe`: item de compra — considera só compras anteriores a ele (para medir impacto).
 * `ateData`: considera só compras com data até esse dia (custo vigente numa data).
 */
export function custosVigentes(state, { antesDe = null, incluindo = null, ateData = null } = {}) {
  let itens = itensCompra(state)
  if (ateData) itens = itens.filter((i) => i.data <= ateData)
  if (antesDe) {
    const lim = ordem(antesDe)
    itens = itens.filter((i) => i.id !== antesDe.id && ordem(i) < lim)
  }
  if (incluindo) itens = [...itens.filter((i) => i.id !== incluindo.id), incluindo]
  const mapa = {}
  for (const i of itens) {
    mapa[i.materiaId] = {
      custoUnitarioBase: i.custoUnitarioBase,
      custoPorKg: i.custoPorKg,
      origem: { compraId: i.compraId, itemId: i.id, data: i.data, fornecedorNome: i.fornecedorNome, numeroNf: i.numeroNf },
    }
  }
  return mapa
}

export function fichaAtual(state, produtoId) {
  let atual = null
  for (const f of state.fichas_tecnicas) if (f.produtoId === produtoId && (!atual || f.versao > atual.versao)) atual = f
  return atual
}

export function fichasDoProduto(state, produtoId) {
  return state.fichas_tecnicas.filter((f) => f.produtoId === produtoId).sort((a, b) => b.versao - a.versao)
}

export function precoAtual(state, produtoId) {
  let atual = null
  for (const p of state.precos_produto) if (p.produtoId === produtoId && (!atual || ordem(p) > ordem(atual))) atual = p
  return atual
}

export function historicoPrecos(state, produtoId) {
  return state.precos_produto.filter((p) => p.produtoId === produtoId).sort((a, b) => ordem(b).localeCompare(ordem(a)))
}

export function custeioProduto(state, produtoId, { custos, ajustes } = {}) {
  const ficha = fichaAtual(state, produtoId)
  if (!ficha) return null
  return {
    ficha,
    ...custearFicha(ficha, { custos: custos || custosVigentes(state), materias: porId(state.materias_primas), ajustes }),
  }
}

export function saldoMaterias(state) {
  return saldos(state.movimentos_estoque, 'materiaId')
}

export function saldoProdutos(state) {
  const base = saldos(state.movimentos_estoque, 'produtoId')
  // Revenda: quantos pacotes dá para vender com a matéria-prima em estoque.
  const revenda = state.produtos.filter((p) => p.revenda)
  if (!revenda.length) return base
  const sm = saldoMaterias(state)
  const custos = custosVigentes(state)
  for (const p of revenda) {
    const linhas = (custeioProduto(state, p.id, { custos })?.linhas || []).filter((l) => l.tipo !== 'custo' && l.materiaId)
    const porPacote = linhas.map((l) => ({ id: l.materiaId, q: l.quantidadeLiquida + l.quantidadeDesperdicio })).filter((x) => x.q > 0)
    if (!porPacote.length) continue
    base[p.id] = Math.floor(Math.min(...porPacote.map((x) => (sm[x.id] || 0) / x.q)) * 1000) / 1000 + (base[p.id] || 0)
  }
  return base
}

/** Análise de preço de um produto com o custo de hoje. */
export function analiseProduto(state, produto, custos) {
  const custeio = custeioProduto(state, produto.id, { custos })
  const preco = precoAtual(state, produto.id)
  if (!custeio || !preco) return { custeio, preco, analise: null }
  const analise = analisarPreco({
    custoPacote: custeio.custoPorPacote,
    preco: preco.preco,
    impostosPct: Number(produto.impostosPct) || 0,
    despesasVarPct: Number(produto.despesasVarPct) || 0,
    fretePorPacote: Number(produto.fretePorPacote) || 0,
  })
  return { custeio, preco, analise }
}

/**
 * Lucro e margem do produto com o custo e o preço informados no cadastro.
 * Sem custo informado, usa o custo da ficha técnica; sem preço informado, o último preço definido.
 */
export function resultadoProduto(state, produto, custos) {
  const custeio = custeioProduto(state, produto.id, { custos })
  const custoFicha = custeio?.custoPorPacote ?? null
  const custoInformado = Number(produto.custoBase) > 0 ? Number(produto.custoBase) : null
  const custoBase = custoInformado ?? custoFicha
  const precoInformado = Number(produto.precoVenda) > 0 ? Number(produto.precoVenda) : null
  const preco = precoInformado ?? precoAtual(state, produto.id)?.preco ?? null
  if (custoBase === null && !(produto.custosAdicionais || []).length) return { custoFicha, preco, resultado: null }
  const resultado = resultadoVenda({
    custoBase: custoBase || 0,
    adicionais: produto.custosAdicionais || [],
    preco: preco || 0,
    impostosPct: produto.impostosPct,
    despesasVarPct: produto.despesasVarPct,
    fretePorPacote: produto.fretePorPacote,
    margemAlvoPct: produto.margemAlvoPct,
  })
  return { custoFicha, preco, resultado: preco ? resultado : { ...resultado, lucroBruto: null, lucroLiquido: null, margemBrutaPct: null, margemLiquidaPct: null, markup: null, markupPct: null } }
}

/** Alertas de margem de todos os produtos ativos (mais graves primeiro). */
export function alertas(state) {
  const custos = custosVigentes(state)
  const lista = []
  for (const produto of state.produtos.filter((p) => p.ativo !== false)) {
    const custeio = custeioProduto(state, produto.id, { custos })
    const preco = precoAtual(state, produto.id)
    if (!custeio || !preco || !custeio.completo) continue
    const av = avaliarProduto({ ...produto, preco: preco.preco }, custeio.custoPorPacote, { custoPacote: preco.custoReferencia, data: preco.data })
    lista.push({ produto, preco, custeio, ...av })
  }
  return lista.sort((a, b) => (NIVEIS[b.nivel]?.ordem || 0) - (NIVEIS[a.nivel]?.ordem || 0))
}

/**
 * Impacto de um item de compra nos produtos que usam aquela matéria-prima:
 * custo por pacote com o preço anterior × com o preço desta compra.
 */
export function impactoDoItem(state, item) {
  const antes = custosVigentes(state, { antesDe: item })
  const depois = { ...antes, [item.materiaId]: { custoUnitarioBase: item.custoUnitarioBase } }
  const resultado = []
  for (const produto of state.produtos) {
    const ficha = fichaAtual(state, produto.id)
    if (!ficha || !(ficha.itens || []).some((l) => l.materiaId === item.materiaId)) continue
    const a = custeioProduto(state, produto.id, { custos: antes })
    const d = custeioProduto(state, produto.id, { custos: depois })
    const preco = precoAtual(state, produto.id)
    const par = {
      impostosPct: Number(produto.impostosPct) || 0,
      despesasVarPct: Number(produto.despesasVarPct) || 0,
      fretePorPacote: Number(produto.fretePorPacote) || 0,
    }
    resultado.push({
      produto,
      custoAntes: a.completo ? a.custoPorPacote : null,
      custoDepois: d.custoPorPacote,
      margemAntes: preco && a.completo ? analisarPreco({ ...par, custoPacote: a.custoPorPacote, preco: preco.preco }).margemPct : null,
      margemDepois: preco ? analisarPreco({ ...par, custoPacote: d.custoPorPacote, preco: preco.preco }).margemPct : null,
      lucroAntes: preco && a.completo ? analisarPreco({ ...par, custoPacote: a.custoPorPacote, preco: preco.preco }).margemContribuicao : null,
      lucroDepois: preco ? analisarPreco({ ...par, custoPacote: d.custoPorPacote, preco: preco.preco }).margemContribuicao : null,
    })
  }
  return resultado
}

/** Carrega todas as tabelas do banco. */
export async function carregarEstado(db) {
  const entradas = await Promise.all(Object.keys(VAZIO).map(async (t) => [t, await db.listar(t)]))
  return Object.fromEntries(entradas)
}

/**
 * Situação de uma compra/produção/perda:
 *  'ativa' | 'corrigida' (foi substituída por uma versão corrigida) | 'excluida' (estornada)
 */
export function situacao(state, entidade, id) {
  if (!estaEstornado(state, entidade, id)) return 'ativa'
  const tabela = entidade === 'compras' ? state.compras : entidade === 'producoes' ? state.producoes : entidade === 'vendas' ? state.vendas : []
  return tabela.some((x) => x.substituiId === id) ? 'corrigida' : 'excluida'
}

/**
 * Movimentações "limpas": sem os lançamentos que foram excluídos/corrigidos
 * e sem os estornos que os anulam (os dois se cancelam no saldo).
 */
export function movimentosAtivos(state) {
  const est = estornados(state)
  return state.movimentos_estoque.filter((m) => {
    if (m.tipo === 'estorno') return false
    if (m.origemTipo && m.origemId && est.has(`${m.origemTipo}:${m.origemId}`)) return false
    if (m.origemTipo === 'perdas') {
      const perda = state.perdas.find((x) => x.id === m.origemId)
      if (perda?.producaoId && est.has(`producoes:${perda.producaoId}`)) return false
    }
    return true
  })
}

/**
 * Matérias-primas cuja compra vigente parece lançada na unidade errada:
 * o insumo vem em pacote, mas a compra entrou em unidades soltas e somou menos de 1 pacote
 * (ex.: 100 "un" a R$ 49,80 quando eram 100 pacotes de 250 envelopes).
 */
export function comprasSuspeitas(state, custos = custosVigentes(state)) {
  const itens = porId(state.compra_itens)
  return state.materias_primas
    .filter((m) => !m.excluidoEm && m.ativo !== false && m.tipo !== 'papel' && Number(m.unidadesPorPacote) > 1)
    .map((m) => ({ materia: m, item: itens[custos[m.id]?.origem?.itemId], origem: custos[m.id]?.origem }))
    .filter(({ materia, item }) => item && item.unidade !== 'pacote' && !(Number(item.fator) > 1) && Number(item.quantidadeBase) < Number(materia.unidadesPorPacote))
}

/** Cadastros em uso (sem arquivados e excluídos), em ordem alfabética — para listas de seleção. */
export function ativos(lista = []) {
  return lista.filter((x) => !x.excluidoEm && x.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome))
}

/** Recebimentos válidos (sem os cancelados e sem os de vendas canceladas). */
export function recebimentosAtivos(state) {
  const est = estornados(state)
  return state.recebimentos.filter((r) => !est.has(`recebimentos:${r.id}`) && !est.has(`vendas:${r.vendaId}`))
}

/** Por venda: recebido, saldo em aberto, situação e a lista de recebimentos. */
export function financeiroVendas(state, hoje = hojeISO()) {
  const porVenda = {}
  for (const r of recebimentosAtivos(state)) (porVenda[r.vendaId] ||= []).push(r)
  const mapa = {}
  for (const v of state.vendas) {
    const recebimentos = (porVenda[v.id] || []).sort((a, b) => `${a.data}${a.criadoEm}`.localeCompare(`${b.data}${b.criadoEm}`))
    const recebido = recebimentos.reduce((s, r) => s + Number(r.valor), 0)
    const total = Number(v.valorTotal) || 0
    mapa[v.id] = { recebido, saldo: Math.max(0, total - recebido), status: statusPagamento({ total, recebido, vencimento: v.vencimento, hoje }), recebimentos }
  }
  return mapa
}

/** Vendas ativas (sem as canceladas/corrigidas), mais recentes primeiro, já com itens e financeiro. */
export function vendasAtivas(state, fin = financeiroVendas(state)) {
  const est = estornados(state)
  const itens = {}
  for (const i of state.venda_itens) (itens[i.vendaId] ||= []).push(i)
  return state.vendas
    .filter((v) => !est.has(`vendas:${v.id}`))
    .map((v) => ({ ...v, itens: itens[v.id] || [], ...fin[v.id] }))
    .sort((a, b) => `${b.data}${b.criadoEm}`.localeCompare(`${a.data}${a.criadoEm}`))
}
