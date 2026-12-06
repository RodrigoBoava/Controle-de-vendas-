// Operações do sistema. Toda operação que mexe em histórico grava, numa só
// transação, o registro principal + movimentações de estoque + auditoria.

import { calcularCompra } from '../calc/compras.js'
import { custoProducao, rotuloCategoria } from '../calc/custos.js'
import { arred } from '../calc/numeros.js'
import { hojeISO } from '../formato.js'
import { VALORES_TIPO } from '../tipos.js'
import { papelValido, unidadesPorToneladaInformadas } from '../calc/papel.js'
import { custeioProduto, custosVigentes, estaEstornado, porId, fichaAtual, financeiroVendas, precoAtual, resultadoProduto } from './derivados.js'
import { FORMAS_PAGAMENTO } from '../calc/vendas.js'

const novoId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`)
const agora = () => new Date().toISOString()
// Data de hoje no fuso do aparelho (no Brasil, toISOString daria o dia seguinte após as 21h).
const hoje = () => hojeISO()

function erro(msg) {
  const e = new Error(msg)
  e.validacao = true
  return e
}

function auditoria(acao, entidade, entidadeId, dados) {
  return { id: novoId(), acao, entidade, entidadeId, dados, criadoEm: agora() }
}

// ---------------------------------------------------------------- Cadastros

const UNIDADES_BASE = ['un', 'kg', 'm', 'l']

export async function salvarFornecedor(db, f) {
  if (!f.nome?.trim()) throw erro('Informe o nome do fornecedor.')
  const dados = { nome: f.nome.trim(), documento: f.documento || '', telefone: f.telefone || '', cidade: f.cidade || '', observacoes: f.observacoes || '', ativo: f.ativo !== false }
  if (f.id) {
    await db.alterar('fornecedores', f.id, dados)
    await db.inserir('auditoria', [auditoria('alterar', 'fornecedores', f.id, dados)])
    return f.id
  }
  const id = novoId()
  await db.inserirLote([
    { tabela: 'fornecedores', linhas: [{ id, ...dados, criadoEm: agora() }] },
    { tabela: 'auditoria', linhas: [auditoria('criar', 'fornecedores', id, dados)] },
  ])
  return id
}

export async function salvarMateria(db, state, m) {
  if (!m.nome?.trim()) throw erro('Informe o nome da matéria-prima.')
  const tipo = VALORES_TIPO.includes(m.tipo) ? m.tipo : 'outro'
  const dados = {
    nome: m.nome.trim(),
    tipo,
    // Papel: unidade-base 'folha' (retangular) ou 'disco' (já cortado, pelo diâmetro).
    unidadeBase: tipo === 'papel' ? (m.unidadeBase === 'disco' ? 'disco' : 'folha') : UNIDADES_BASE.includes(m.unidadeBase) ? m.unidadeBase : 'un',
    larguraCm: tipo === 'papel' && m.unidadeBase !== 'disco' && Number(m.larguraCm) > 0 ? Number(m.larguraCm) : null,
    alturaCm: tipo === 'papel' && m.unidadeBase !== 'disco' && Number(m.alturaCm) > 0 ? Number(m.alturaCm) : null,
    diametroCm: tipo === 'papel' && m.unidadeBase === 'disco' && Number(m.diametroCm) > 0 ? Number(m.diametroCm) : null,
    espessuraMm: tipo === 'papel' && Number(m.espessuraMm) > 0 ? Number(m.espessuraMm) : null,
    // Como vem do fornecedor: pacotes por tonelada × unidades por pacote (opcional)
    pacotesPorTonelada: tipo === 'papel' && Number(m.pacotesPorTonelada) > 0 ? Number(m.pacotesPorTonelada) : null,
    // Qualquer insumo pode vir em pacote (ex.: envelope: 1 pacote = 500 un)
    unidadesPorPacote: Number(m.unidadesPorPacote) > 0 ? Number(m.unidadesPorPacote) : null,
    // O peso vem de folhas/discos por tonelada OU da gramatura (um dos dois).
    folhasPorTonelada: tipo === 'papel' && unidadesPorToneladaInformadas(m) > 0 ? unidadesPorToneladaInformadas(m) : null,
    gramatura: tipo === 'papel' && !(unidadesPorToneladaInformadas(m) > 0) && Number(m.gramatura) > 0 ? Number(m.gramatura) : null,
    estoqueMinimo: Number(m.estoqueMinimo) || 0,
    ativo: m.ativo !== false,
  }
  if (tipo === 'papel' && !papelValido(dados)) {
    throw erro('Para papel, informe quantas folhas/discos vêm por tonelada (ou pacotes por tonelada e unidades por pacote). Sem isso, informe medidas e gramatura.')
  }
  if (m.id) {
    const atual = state.materias_primas.find((x) => x.id === m.id)
    const usada = state.compra_itens.some((i) => i.materiaId === m.id)
    // Trocar o tipo entre insumos que não são papel (ex.: outro -> envelope) é só uma classificação.
    const mudouTipoPapel = atual && atual.tipo !== dados.tipo && (atual.tipo === 'papel' || dados.tipo === 'papel')
    const mudouFisico = atual && (mudouTipoPapel || ['unidadeBase', 'larguraCm', 'alturaCm', 'diametroCm', 'gramatura', 'folhasPorTonelada', 'unidadesPorPacote', 'espessuraMm'].some((k) => String(atual[k] ?? '') !== String(dados[k] ?? '')))
    if (usada && mudouFisico) {
      throw erro('Esta matéria-prima já tem compras registradas: tipo, unidade, medidas, espessura e folhas por tonelada não podem mudar (isso alteraria custos antigos). Cadastre uma nova matéria-prima.')
    }
    await db.alterar('materias_primas', m.id, dados)
    await db.inserir('auditoria', [auditoria('alterar', 'materias_primas', m.id, dados)])
    return m.id
  }
  const id = novoId()
  await db.inserirLote([
    { tabela: 'materias_primas', linhas: [{ id, ...dados, criadoEm: agora() }] },
    { tabela: 'auditoria', linhas: [auditoria('criar', 'materias_primas', id, dados)] },
  ])
  return id
}

export async function salvarProduto(db, p) {
  if (!p.nome?.trim()) throw erro('Informe o nome do produto.')
  const n = (v) => (v === '' || v === null || v === undefined ? null : Number(v))
  const dados = {
    nome: p.nome.trim(),
    codigo: p.codigo || '',
    categoria: p.categoria || '',
    impostosPct: n(p.impostosPct) ?? 0,
    despesasVarPct: n(p.despesasVarPct) ?? 0,
    fretePorPacote: n(p.fretePorPacote) ?? 0,
    margemMinimaPct: n(p.margemMinimaPct),
    margemCriticaPct: n(p.margemCriticaPct),
    margemAlvoPct: n(p.margemAlvoPct),
    // Custo e preço informados direto no produto (R$ por pacote)
    custoBase: n(p.custoBase),
    precoVenda: n(p.precoVenda),
    revenda: !!p.revenda,
    custosAdicionais: (p.custosAdicionais || [])
      .filter((a) => String(a?.descricao || '').trim() || Number(a?.valor) > 0)
      .map((a) => ({ descricao: String(a.descricao || '').trim(), valor: Number(a.valor) || 0 })),
    ativo: p.ativo !== false,
  }
  if (dados.custoBase !== null && dados.custoBase < 0) throw erro('O custo do produto não pode ser negativo.')
  if (dados.precoVenda !== null && dados.precoVenda < 0) throw erro('O preço de venda não pode ser negativo.')
  dados.custosAdicionais.forEach((a, i) => {
    if (!a.descricao) throw erro(`Custo adicional ${i + 1}: informe a descrição (ex.: plástico, tinta).`)
    if (!(a.valor >= 0)) throw erro(`Custo adicional ${i + 1}: valor inválido.`)
  })
  if (dados.margemCriticaPct !== null && dados.margemMinimaPct !== null && dados.margemCriticaPct > dados.margemMinimaPct) {
    throw erro('A margem crítica deve ser menor ou igual à margem mínima.')
  }
  if (dados.margemAlvoPct !== null && dados.margemMinimaPct !== null && dados.margemAlvoPct < dados.margemMinimaPct) {
    throw erro('A margem desejada deve ser maior ou igual à margem mínima.')
  }
  if (p.id) {
    await db.alterar('produtos', p.id, dados)
    await db.inserir('auditoria', [auditoria('alterar', 'produtos', p.id, dados)])
    return p.id
  }
  const id = novoId()
  await db.inserirLote([
    { tabela: 'produtos', linhas: [{ id, ...dados, criadoEm: agora() }] },
    { tabela: 'auditoria', linhas: [auditoria('criar', 'produtos', id, dados)] },
  ])
  return id
}

// ------------------------------------------------------------ Ficha técnica

/** Cada alteração cria uma NOVA versão. Produções antigas apontam para a versão usada. */
export async function salvarFicha(db, state, { produtoId, unidadesPorPacote, itens, observacao }) {
  if (!produtoId) throw erro('Produto não informado.')
  if (!(Number(unidadesPorPacote) > 0)) throw erro('Informe quantas unidades vão em cada pacote.')
  if (!itens?.length) throw erro('A ficha técnica precisa de pelo menos um item.')
  const materias = porId(state.materias_primas)
  const limpos = itens.map((l, i) => {
    if (l.tipo === 'custo') {
      if (l.valorPorPacote === '' || l.valorPorPacote === null || l.valorPorPacote === undefined || !(Number(l.valorPorPacote) > 0)) {
        throw erro(`Custo adicional "${l.descricao || rotuloCategoria(l.categoria)}" (linha ${i + 1}): informe quanto custa por pacote, em reais. Ex.: 0,50. Se não tem custo, remova a linha.`)
      }
      return { tipo: 'custo', categoria: l.categoria || 'outros', descricao: l.descricao || '', valorPorPacote: Number(l.valorPorPacote) }
    }
    const m = materias[l.materiaId]
    if (!m) throw erro(`Linha ${i + 1}: escolha a matéria-prima.`)
    if (m.tipo === 'papel') {
      if (m.unidadeBase === 'disco') {
        // Disco já vem cortado: 1 peça por "folha"; informa-se quantos discos vão em cada unidade.
        return { tipo: 'papel', materiaId: m.id, pecasPorFolha: 1, pecasPorUnidade: Number(l.pecasPorUnidade) || 1, desperdicioPct: Number(l.desperdicioPct) || 0 }
      }
      if (!(Number(l.pecasPorFolha) > 0)) throw erro(`Linha ${i + 1}: informe quantas peças saem de uma folha.`)
      return { tipo: 'papel', materiaId: m.id, pecasPorFolha: Number(l.pecasPorFolha), pecasPorUnidade: Number(l.pecasPorUnidade) || 1, desperdicioPct: Number(l.desperdicioPct) || 0 }
    }
    if (!(Number(l.quantidadePorPacote) > 0)) throw erro(`Linha ${i + 1}: informe a quantidade por pacote.`)
    return { tipo: 'material', materiaId: m.id, quantidadePorPacote: Number(l.quantidadePorPacote), desperdicioPct: Number(l.desperdicioPct) || 0 }
  })
  const atual = fichaAtual(state, produtoId)
  const ficha = {
    id: novoId(),
    produtoId,
    versao: (atual?.versao || 0) + 1,
    unidadesPorPacote: Number(unidadesPorPacote),
    itens: limpos,
    observacao: observacao || '',
    criadoEm: agora(),
  }
  await db.inserirLote([
    { tabela: 'fichas_tecnicas', linhas: [ficha] },
    { tabela: 'auditoria', linhas: [auditoria('nova_versao', 'fichas_tecnicas', ficha.id, { produtoId, versao: ficha.versao })] },
  ])
  return ficha
}

// ------------------------------------------------------------------ Preços

/** Novo preço de venda. Guarda o custo vigente no momento (base dos alertas). */
export async function definirPreco(db, state, { produtoId, preco, data, motivo }) {
  if (!(Number(preco) > 0)) throw erro('Informe um preço de venda maior que zero.')
  const custeio = custeioProduto(state, produtoId)
  if (!custeio) throw erro('Cadastre a ficha técnica antes de definir o preço.')
  if (!custeio.completo) throw erro('A ficha técnica tem matérias-primas sem compra registrada; o custo ainda não é confiável.')
  const registro = {
    id: novoId(),
    produtoId,
    preco: Number(preco),
    data: data || hoje(),
    custoReferencia: arred(custeio.custoPorPacote, 6),
    fichaId: custeio.ficha.id,
    motivo: motivo || '',
    criadoEm: agora(),
  }
  await db.inserirLote([
    { tabela: 'precos_produto', linhas: [registro] },
    { tabela: 'auditoria', linhas: [auditoria('definir_preco', 'precos_produto', registro.id, registro)] },
  ])
  return registro
}

// ------------------------------------------------------------------ Compras

function montarCompra(state, compra) {
  if (!compra.fornecedorId) throw erro('Escolha o fornecedor.')
  if (!compra.data) throw erro('Informe a data da compra.')
  if (!compra.itens?.length) throw erro('Adicione pelo menos um item.')
  compra.itens.forEach((it, i) => {
    if (!it.materiaId) throw erro(`Item ${i + 1}: escolha a matéria-prima.`)
    if (!(Number(it.quantidade) > 0)) throw erro(`Item ${i + 1}: quantidade deve ser maior que zero.`)
    if (!(Number(it.precoUnitario) >= 0)) throw erro(`Item ${i + 1}: preço inválido.`)
    if (it.unidade === 'emb' && !(Number(it.fator) > 0)) throw erro(`Item ${i + 1}: informe quantas unidades vêm em cada embalagem.`)
    if (!(Number(it.precoUnitario) > 0)) throw erro(`Item ${i + 1}: informe o preço ou o valor total.`)
  })
  const materias = porId(state.materias_primas)
  const calc = calcularCompra(compra, materias)
  calc.itens.forEach((it, i) => {
    const porPeso = (v, f) => Number(v) && (f === 'kg' || f === 't')
    if ((porPeso(it.freteValor, it.freteForma) || porPeso(it.ipiValor, it.ipiForma)) && !(it.pesoKg > 0)) {
      throw erro(`Item ${i + 1}: frete/IPI por kg ou tonelada precisa do peso do item. Use "total" ou "%".`)
    }
  })
  const compraId = novoId()
  const criadoEm = agora()
  const cab = {
    id: compraId,
    fornecedorId: compra.fornecedorId,
    data: compra.data,
    numeroNf: compra.numeroNf || '',
    frete: Number(compra.frete) || 0,
    outrasDespesas: Number(compra.outrasDespesas) || 0,
    desconto: Number(compra.desconto) || 0,
    metodoRateio: compra.metodoRateio || 'valor',
    valorMercadoria: arred(calc.valorMercadoria, 2),
    valorTotal: arred(calc.valorTotal, 2),
    observacao: compra.observacao || '',
    criadoEm,
  }
  const itens = calc.itens.map((it) => ({
    id: novoId(),
    compraId,
    materiaId: it.materiaId,
    quantidade: Number(it.quantidade),
    unidade: it.unidade || it.materia.unidadeBase,
    fator: Number(it.fator) || 1,
    precoUnitario: Number(it.precoUnitario),
    quantidadeBase: arred(it.quantidadeBase, 6),
    pesoKg: arred(it.pesoKg, 6),
    valorMercadoria: arred(it.valorMercadoria, 2),
    freteValor: Number(it.freteValor) || 0,
    freteForma: it.freteForma || 'total',
    freteItem: arred(it.freteItem, 2),
    ipiValor: Number(it.ipiValor) || 0,
    ipiForma: it.ipiForma || '%',
    ipiItem: arred(it.ipiItem, 2),
    rateioFrete: it.rateio.frete,
    rateioOutras: it.rateio.outrasDespesas,
    rateioDesconto: it.rateio.desconto,
    custoTotal: arred(it.custoTotal, 2),
    custoUnitarioBase: arred(it.custoUnitarioBase, 6),
    custoPorKg: it.custoPorKg === null ? null : arred(it.custoPorKg, 6),
    criadoEm,
  }))
  const movs = itens.map((it) => ({
    id: novoId(),
    data: compra.data,
    materiaId: it.materiaId,
    produtoId: null,
    quantidade: it.quantidadeBase,
    tipo: 'compra',
    origemTipo: 'compras',
    origemId: compraId,
    custoUnitario: it.custoUnitarioBase,
    observacao: `NF ${cab.numeroNf || 's/n'}`,
    criadoEm,
  }))
  const lote = [
    { tabela: 'compras', linhas: [cab] },
    { tabela: 'compra_itens', linhas: itens },
    { tabela: 'movimentos_estoque', linhas: movs },
    { tabela: 'auditoria', linhas: [auditoria('registrar', 'compras', compraId, { ...cab, itens: itens.length })] },
  ]
  return { lote, resultado: { compra: cab, itens } }
}

export async function registrarCompra(db, state, compra) {
  const { lote, resultado } = montarCompra(state, compra)
  await db.inserirLote(lote)
  return resultado
}

/** Estorno: não apaga a compra; grava o estorno e devolve o estoque. */
function montarEstornoCompra(state, compraId, motivo) {
  if (!motivo?.trim()) throw erro('Informe o motivo do estorno.')
  if (estaEstornado(state, 'compras', compraId)) throw erro('Esta compra já foi estornada.')
  const itens = state.compra_itens.filter((i) => i.compraId === compraId)
  const criadoEm = agora()
  const est = { id: novoId(), entidade: 'compras', entidadeId: compraId, motivo: motivo.trim(), criadoEm }
  const movs = itens.map((it) => ({
    id: novoId(),
    data: hoje(),
    materiaId: it.materiaId,
    produtoId: null,
    quantidade: -it.quantidadeBase,
    tipo: 'estorno',
    origemTipo: 'estornos',
    origemId: est.id,
    custoUnitario: it.custoUnitarioBase,
    observacao: `Estorno da compra: ${est.motivo}`,
    criadoEm,
  }))
  const lote = [
    { tabela: 'estornos', linhas: [est] },
    { tabela: 'movimentos_estoque', linhas: movs },
    { tabela: 'auditoria', linhas: [auditoria('estornar', 'compras', compraId, { motivo: est.motivo })] },
  ]
  return { lote, resultado: est }
}

export async function estornarCompra(db, state, compraId, motivo) {
  const { lote, resultado } = montarEstornoCompra(state, compraId, motivo)
  await db.inserirLote(lote)
  return resultado
}

/**
 * Corrigir (editar) uma compra: estorna a original e grava a versão corrigida,
 * tudo numa única transação. A original continua no histórico, marcada como corrigida.
 */
export async function corrigirCompra(db, state, compraId, novaCompra, motivo) {
  const est = montarEstornoCompra(state, compraId, motivo || 'Correção da compra')
  const nova = montarCompra(state, novaCompra)
  nova.lote.find((l) => l.tabela === 'compras').linhas[0].substituiId = compraId
  await db.inserirLote([...est.lote, ...nova.lote])
  return nova.resultado
}

// ----------------------------------------------------------------- Produção

/**
 * Registra produção com o custo VIGENTE (retrato gravado — nunca muda depois).
 *  pacotes: pacotes produzidos (incluindo os refugados)
 *  pacotesRefugados: pacotes perdidos/defeituosos
 *  perdasExtras: [{ materiaId, quantidade, motivo }] consumo acima do previsto na ficha
 */
function montarProducao(state, { produtoId, data, pacotes, pacotesRefugados = 0, perdasExtras = [], observacao }) {
  const p = Number(pacotes)
  const ref = Number(pacotesRefugados) || 0
  if (!produtoId) throw erro('Escolha o produto.')
  if (!(p > 0)) throw erro('Informe a quantidade de pacotes produzidos.')
  if (ref < 0 || ref > p) throw erro('Pacotes refugados deve estar entre 0 e o total produzido.')
  const dataP = data || hoje()
  // Custo vigente NA DATA da produção (compras até essa data).
  const custos = custosVigentes(state, { ateData: dataP })
  const custeio = custeioProduto(state, produtoId, { custos })
  if (!custeio) throw erro('Este produto não tem ficha técnica.')
  if (!custeio.completo) throw erro(`Custo incompleto: ${custeio.pendencias.join('; ')}`)

  const prod = custoProducao(custeio, p)
  const materias = porId(state.materias_primas)
  const producaoId = novoId()
  const criadoEm = agora()

  const perdas = perdasExtras
    .filter((x) => x.materiaId && Number(x.quantidade) > 0)
    .map((x) => {
      const cu = custos[x.materiaId]?.custoUnitarioBase || 0
      return {
        id: novoId(),
        data: dataP,
        materiaId: x.materiaId,
        produtoId: null,
        producaoId,
        quantidade: Number(x.quantidade),
        unidade: materias[x.materiaId]?.unidadeBase || 'un',
        motivo: x.motivo || 'Perda na produção',
        custoUnitario: arred(cu, 6),
        custoTotal: arred(cu * Number(x.quantidade), 2),
        criadoEm,
      }
    })
  const custoPerdas = perdas.reduce((s, x) => s + x.custoTotal, 0)
  const bons = p - ref
  const custoTotalReal = prod.custoTotal + custoPerdas

  const registro = {
    id: producaoId,
    data: dataP,
    produtoId,
    fichaId: custeio.ficha.id,
    fichaVersao: custeio.ficha.versao,
    pacotes: p,
    pacotesRefugados: ref,
    pacotesBons: bons,
    custoPorPacotePrevisto: arred(custeio.custoPorPacote, 6),
    custoMateriais: arred(prod.custoMateriais, 2),
    custoDesperdicioPrevisto: arred(prod.custoDesperdicio, 2),
    custoAdicionais: arred(prod.custoAdicionais, 2),
    custoPerdasExtras: arred(custoPerdas, 2),
    custoTotal: arred(custoTotalReal, 2),
    custoPorPacoteReal: bons > 0 ? arred(custoTotalReal / bons, 6) : null,
    // Retrato completo do cálculo: cada linha com custo unitário e a compra de origem.
    detalhe: custeio.linhas.map((l) => ({
      tipo: l.tipo,
      materiaId: l.materiaId || null,
      nome: l.nome,
      unidade: l.unidade,
      quantidadePorPacote: l.quantidadeLiquida + l.quantidadeDesperdicio,
      desperdicioPct: l.desperdicioPct || 0,
      custoUnitario: l.custoUnitario,
      custoPorPacote: l.custo,
      origem: l.origem || null,
    })),
    observacao: observacao || '',
    criadoEm,
  }

  const movs = [
    ...prod.consumo.map((c) => ({
      id: novoId(),
      data: dataP,
      materiaId: c.materiaId,
      produtoId: null,
      quantidade: -arred(c.quantidade, 6),
      tipo: 'producao_consumo',
      origemTipo: 'producoes',
      origemId: producaoId,
      custoUnitario: custos[c.materiaId]?.custoUnitarioBase ?? null,
      observacao: '',
      criadoEm,
    })),
    ...perdas.map((x) => ({
      id: novoId(),
      data: dataP,
      materiaId: x.materiaId,
      produtoId: null,
      quantidade: -x.quantidade,
      tipo: 'perda',
      origemTipo: 'perdas',
      origemId: x.id,
      custoUnitario: x.custoUnitario,
      observacao: x.motivo,
      criadoEm,
    })),
  ]
  if (bons > 0) {
    movs.push({
      id: novoId(),
      data: dataP,
      materiaId: null,
      produtoId,
      quantidade: bons,
      tipo: 'producao_entrada',
      origemTipo: 'producoes',
      origemId: producaoId,
      custoUnitario: registro.custoPorPacoteReal,
      observacao: '',
      criadoEm,
    })
  }
  const lote = [
    { tabela: 'producoes', linhas: [registro] },
    { tabela: 'perdas', linhas: perdas },
    { tabela: 'movimentos_estoque', linhas: movs },
    { tabela: 'auditoria', linhas: [auditoria('registrar', 'producoes', producaoId, { produtoId, pacotes: p, custoTotal: registro.custoTotal })] },
  ]
  return { lote, resultado: registro }
}

export async function registrarProducao(db, state, dados) {
  const { lote, resultado } = montarProducao(state, dados)
  await db.inserirLote(lote)
  return resultado
}

function montarEstornoProducao(state, producaoId, motivo) {
  if (!motivo?.trim()) throw erro('Informe o motivo do estorno.')
  if (estaEstornado(state, 'producoes', producaoId)) throw erro('Esta produção já foi estornada.')
  const criadoEm = agora()
  const est = { id: novoId(), entidade: 'producoes', entidadeId: producaoId, motivo: motivo.trim(), criadoEm }
  const perdaIds = new Set(state.perdas.filter((x) => x.producaoId === producaoId).map((x) => x.id))
  const originais = state.movimentos_estoque.filter((m) => (m.origemTipo === 'producoes' && m.origemId === producaoId) || (m.origemTipo === 'perdas' && perdaIds.has(m.origemId)))
  const movs = originais.map((m) => ({
    ...m,
    id: novoId(),
    data: hoje(),
    quantidade: -m.quantidade,
    tipo: 'estorno',
    origemTipo: 'estornos',
    origemId: est.id,
    observacao: `Estorno da produção: ${est.motivo}`,
    criadoEm,
  }))
  const estPerdas = [...perdaIds].map((id) => ({ id: novoId(), entidade: 'perdas', entidadeId: id, motivo: `Estorno da produção: ${est.motivo}`, criadoEm }))
  const lote = [
    { tabela: 'estornos', linhas: [est, ...estPerdas] },
    { tabela: 'movimentos_estoque', linhas: movs },
    { tabela: 'auditoria', linhas: [auditoria('estornar', 'producoes', producaoId, { motivo: est.motivo })] },
  ]
  return { lote, resultado: est }
}

export async function estornarProducao(db, state, producaoId, motivo) {
  const { lote, resultado } = montarEstornoProducao(state, producaoId, motivo)
  await db.inserirLote(lote)
  return resultado
}

/** Corrigir (editar) uma produção: estorna a original e grava a corrigida, numa só transação. */
export async function corrigirProducao(db, state, producaoId, dados, motivo) {
  const est = montarEstornoProducao(state, producaoId, motivo || 'Correção da produção')
  const nova = montarProducao(state, dados)
  nova.lote.find((l) => l.tabela === 'producoes').linhas[0].substituiId = producaoId
  await db.inserirLote([...est.lote, ...nova.lote])
  return nova.resultado
}

// ------------------------------------------------------- Perdas e ajustes

/** Perda avulsa (ex.: papel molhado no estoque, pacotes danificados). */
export async function registrarPerda(db, state, { materiaId, produtoId, quantidade, motivo, data }) {
  const q = Number(quantidade)
  if (!materiaId && !produtoId) throw erro('Escolha a matéria-prima ou o produto.')
  if (!(q > 0)) throw erro('Quantidade deve ser maior que zero.')
  if (!motivo?.trim()) throw erro('Informe o motivo da perda.')
  const dataPerda = data || hoje()
  const custos = custosVigentes(state, { ateData: dataPerda })
  const cu = materiaId ? custos[materiaId]?.custoUnitarioBase || 0 : custeioProduto(state, produtoId, { custos })?.custoPorPacote || 0
  const criadoEm = agora()
  const perda = {
    id: novoId(),
    data: dataPerda,
    materiaId: materiaId || null,
    produtoId: produtoId || null,
    producaoId: null,
    quantidade: q,
    unidade: materiaId ? state.materias_primas.find((m) => m.id === materiaId)?.unidadeBase : 'pacote',
    motivo: motivo.trim(),
    custoUnitario: arred(cu, 6),
    custoTotal: arred(cu * q, 2),
    criadoEm,
  }
  await db.inserirLote([
    { tabela: 'perdas', linhas: [perda] },
    {
      tabela: 'movimentos_estoque',
      linhas: [{ id: novoId(), data: perda.data, materiaId: perda.materiaId, produtoId: perda.produtoId, quantidade: -q, tipo: 'perda', origemTipo: 'perdas', origemId: perda.id, custoUnitario: perda.custoUnitario, observacao: perda.motivo, criadoEm }],
    },
    { tabela: 'auditoria', linhas: [auditoria('registrar', 'perdas', perda.id, perda)] },
  ])
  return perda
}

/** Ajuste de inventário: grava a diferença entre o contado e o saldo do sistema. */
export async function ajustarEstoque(db, { materiaId, produtoId, diferenca, motivo, data }) {
  const d = Number(diferenca)
  if (!d) throw erro('A diferença não pode ser zero.')
  if (!motivo?.trim()) throw erro('Informe o motivo do ajuste.')
  const criadoEm = agora()
  const mov = { id: novoId(), data: data || hoje(), materiaId: materiaId || null, produtoId: produtoId || null, quantidade: d, tipo: 'ajuste', origemTipo: null, origemId: null, custoUnitario: null, observacao: motivo.trim(), criadoEm }
  await db.inserirLote([
    { tabela: 'movimentos_estoque', linhas: [mov] },
    { tabela: 'auditoria', linhas: [auditoria('ajuste_estoque', 'movimentos_estoque', mov.id, mov)] },
  ])
  return mov
}

/** Excluir (estornar) uma perda avulsa. Perdas de produção são excluídas junto com a produção. */
export async function estornarPerda(db, state, perdaId, motivo) {
  if (!motivo?.trim()) throw erro('Informe o motivo.')
  const perda = state.perdas.find((x) => x.id === perdaId)
  if (!perda) throw erro('Perda não encontrada.')
  if (perda.producaoId) throw erro('Esta perda faz parte de uma produção: exclua ou corrija a produção.')
  if (estaEstornado(state, 'perdas', perdaId)) throw erro('Esta perda já foi excluída.')
  const criadoEm = agora()
  const est = { id: novoId(), entidade: 'perdas', entidadeId: perdaId, motivo: motivo.trim(), criadoEm }
  const movs = state.movimentos_estoque
    .filter((m) => m.origemTipo === 'perdas' && m.origemId === perdaId)
    .map((m) => ({ ...m, id: novoId(), data: hoje(), quantidade: -m.quantidade, tipo: 'estorno', origemTipo: 'estornos', origemId: est.id, observacao: `Estorno da perda: ${est.motivo}`, criadoEm }))
  await db.inserirLote([
    { tabela: 'estornos', linhas: [est] },
    { tabela: 'movimentos_estoque', linhas: movs },
    { tabela: 'auditoria', linhas: [auditoria('estornar', 'perdas', perdaId, { motivo: est.motivo })] },
  ])
  return est
}

// ------------------------------------------------- Exclusão de cadastros

/** Onde um cadastro é usado. Lista vazia = pode ser excluído de verdade. */
export function usosDoCadastro(state, tabela, id) {
  const usos = []
  const add = (n, rotulo) => n && usos.push(`${n} ${rotulo}`)
  if (tabela === 'fornecedores') add(state.compras.filter((c) => c.fornecedorId === id).length, 'compra(s)')
  if (tabela === 'materias_primas') {
    add(state.compra_itens.filter((i) => i.materiaId === id).length, 'item(ns) de compra')
    add(state.fichas_tecnicas.filter((f) => (f.itens || []).some((l) => l.materiaId === id)).length, 'ficha(s) técnica(s)')
    add(state.movimentos_estoque.filter((m) => m.materiaId === id).length, 'movimentação(ões) de estoque')
    add(state.perdas.filter((x) => x.materiaId === id).length, 'perda(s)')
  }
  if (tabela === 'clientes') add(state.vendas.filter((v) => v.clienteId === id).length, 'venda(s)')
  if (tabela === 'produtos') {
    add(state.venda_itens.filter((i) => i.produtoId === id).length, 'item(ns) de venda')
    add(state.fichas_tecnicas.filter((f) => f.produtoId === id).length, 'ficha(s) técnica(s)')
    add(state.precos_produto.filter((x) => x.produtoId === id).length, 'preço(s)')
    add(state.producoes.filter((x) => x.produtoId === id).length, 'produção(ões)')
    add(state.movimentos_estoque.filter((m) => m.produtoId === id).length, 'movimentação(ões) de estoque')
  }
  return usos
}

/**
 * Exclui um cadastro que nunca foi usado. Se já foi usado, não pode sumir
 * (apagaria a origem de valores do histórico): nesse caso, arquive.
 */
export async function excluirCadastro(db, state, tabela, id) {
  if (!['fornecedores', 'materias_primas', 'produtos', 'clientes'].includes(tabela)) throw erro('Exclusão não permitida.')
  const usos = usosDoCadastro(state, tabela, id)
  if (usos.length) throw erro(`Não dá para excluir: já usado em ${usos.join(', ')}. Use "Arquivar" para esconder.`)
  const registro = state[tabela].find((x) => x.id === id)
  await db.excluir(tabela, id)
  await db.inserir('auditoria', [auditoria('excluir', tabela, id, { nome: registro?.nome })])
}

/**
 * Exclui um cadastro que JÁ foi usado: some de todas as telas (inclusive dos
 * arquivados), mas o registro continua no banco para o histórico não perder a origem.
 */
export async function excluirCadastroUsado(db, tabela, id) {
  if (!['fornecedores', 'materias_primas', 'produtos', 'clientes'].includes(tabela)) throw erro('Exclusão não permitida.')
  await db.alterar(tabela, id, { ativo: false, excluidoEm: agora() })
  await db.inserir('auditoria', [auditoria('excluir', tabela, id, { modo: 'oculto (já usado no histórico)' })])
}

/** Arquivar (esconder das listas e seleções) ou reativar um cadastro. */
export async function definirAtivo(db, tabela, id, ativo) {
  if (!['fornecedores', 'materias_primas', 'produtos', 'clientes'].includes(tabela)) throw erro('Operação não permitida.')
  await db.alterar(tabela, id, { ativo })
  await db.inserir('auditoria', [auditoria(ativo ? 'reativar' : 'arquivar', tabela, id, {})])
}

// ------------------------------------------------------------------- Vendas

export async function salvarCliente(db, c) {
  if (!c.nome?.trim()) throw erro('Informe o nome do cliente.')
  const t = (v) => String(v ?? '').trim()
  const dados = { nome: t(c.nome), documento: t(c.documento), telefone: t(c.telefone), cidade: t(c.cidade), endereco: t(c.endereco), observacoes: t(c.observacoes), ativo: c.ativo !== false }
  if (c.id) {
    await db.alterar('clientes', c.id, dados)
    await db.inserir('auditoria', [auditoria('alterar', 'clientes', c.id, dados)])
    return c.id
  }
  const id = novoId()
  await db.inserirLote([
    { tabela: 'clientes', linhas: [{ id, ...dados, criadoEm: agora() }] },
    { tabela: 'auditoria', linhas: [auditoria('criar', 'clientes', id, dados)] },
  ])
  return id
}

const FORMAS = FORMAS_PAGAMENTO.map((f) => f.value)

/** Preço sugerido de 1 pacote: o do cadastro do produto ou o último preço definido. */
export function precoPadraoPacote(state, produto) {
  if (Number(produto?.precoVenda) > 0) return Number(produto.precoVenda)
  return precoAtual(state, produto?.id)?.preco ?? null
}

/**
 * Monta a venda (sem gravar).
 * venda = { data, clienteId, numero, itens: [{ produtoId, quantidade, unidade: 'pacote'|'un', precoUnitario }],
 *           desconto, frete, observacao, pagamento: 'pago'|'a_receber', forma, vencimento }
 */
function montarVenda(state, v, { substituiId = null, recebimentosAnteriores = [] } = {}) {
  if (!v.clienteId) throw erro('Escolha o cliente.')
  if (!v.data) throw erro('Informe a data da venda.')
  if (!FORMAS.includes(v.forma)) throw erro('Escolha a forma de pagamento.')
  const linhas = (v.itens || []).filter((i) => i.produtoId || Number(i.quantidade) > 0)
  if (!linhas.length) throw erro('Adicione pelo menos um produto.')
  const produtos = porId(state.produtos)
  const custos = custosVigentes(state)
  const vendaId = novoId()
  const criadoEm = agora()

  const itens = linhas.map((l, i) => {
    const produto = produtos[l.produtoId]
    if (!produto) throw erro(`Item ${i + 1}: escolha o produto.`)
    const q = Number(l.quantidade)
    if (!(q > 0)) throw erro(`Item ${i + 1}: informe a quantidade.`)
    const preco = Number(l.precoUnitario)
    if (!(preco >= 0) || l.precoUnitario === '' || l.precoUnitario === null || l.precoUnitario === undefined) throw erro(`Item ${i + 1}: informe o preço.`)
    const unidade = l.unidade === 'un' ? 'un' : 'pacote'
    const upp = Number(fichaAtual(state, produto.id)?.unidadesPorPacote) || null
    if (unidade === 'un' && !upp) throw erro(`Item ${i + 1}: para vender por unidade, a ficha técnica de "${produto.nome}" precisa dizer quantas unidades vão no pacote.`)
    const quantidadePacotes = unidade === 'un' ? q / upp : q
    // Custo do momento (fica gravado: o lucro desta venda não muda se o custo mudar depois)
    const custoPacote = resultadoProduto(state, produto, custos).resultado?.custoReal ?? 0
    return {
      id: novoId(),
      vendaId,
      produtoId: produto.id,
      quantidade: q,
      unidade,
      unidadesPorPacote: upp,
      quantidadePacotes: arred(quantidadePacotes, 6),
      precoUnitario: preco,
      valorTotal: arred(q * preco, 2),
      custoUnitario: arred(custoPacote, 6),
      custoTotal: arred(custoPacote * quantidadePacotes, 2),
      impostosPct: Number(produto.impostosPct) || 0,
      despesasVarPct: Number(produto.despesasVarPct) || 0,
      fretePorPacote: Number(produto.fretePorPacote) || 0,
      criadoEm,
    }
  })

  const valorProdutos = arred(itens.reduce((s, i) => s + i.valorTotal, 0), 2)
  const desconto = arred(Number(v.desconto) || 0, 2)
  const frete = arred(Number(v.frete) || 0, 2)
  if (desconto < 0 || frete < 0) throw erro('Desconto e frete não podem ser negativos.')
  if (desconto > valorProdutos) throw erro('O desconto é maior que o valor dos produtos.')
  const valorTotal = arred(valorProdutos - desconto + frete, 2)

  const numero = String(v.numero || '').trim()
  const numeroAntigo = substituiId ? state.vendas.find((x) => x.id === substituiId)?.numero : null
  if (numero && numero !== numeroAntigo) {
    const est = new Set(state.estornos.filter((e) => e.entidade === 'vendas').map((e) => e.entidadeId))
    const repetida = state.vendas.find((x) => x.numero === numero && x.id !== substituiId && !est.has(x.id))
    if (repetida) throw erro(`Já existe uma venda com o nº ${numero}. Use outro número ou deixe em branco para o sistema numerar sozinho.`)
  }

  const venda = {
    id: vendaId,
    data: v.data,
    clienteId: v.clienteId,
    numero,
    formaPagamento: v.forma,
    vencimento: v.pagamento === 'pago' ? null : v.vencimento || null,
    valorProdutos,
    desconto,
    frete,
    valorTotal,
    custoTotal: arred(itens.reduce((s, i) => s + i.custoTotal, 0), 2),
    observacao: String(v.observacao || '').trim(),
    substituiId,
    criadoEm,
  }

  // Recebimentos: os da venda anterior (quando é correção) + o pagamento à vista, se houver.
  const recebimentos = recebimentosAnteriores.map((r) => ({ id: novoId(), vendaId, data: r.data, valor: r.valor, forma: r.forma, observacao: r.observacao || '', criadoEm }))
  const jaRecebido = recebimentos.reduce((s, r) => s + Number(r.valor), 0)
  if (v.pagamento === 'pago' && valorTotal - jaRecebido > 0.005) {
    recebimentos.push({ id: novoId(), vendaId, data: v.data, valor: arred(valorTotal - jaRecebido, 2), forma: v.forma, observacao: 'Pago na venda', criadoEm })
  }

  // Produto fabricado: sai do estoque de produto acabado.
  // Produto de revenda: sai direto da matéria-prima comprada (pela ficha técnica).
  const obs = `Venda${venda.numero ? ` nº ${venda.numero}` : ''}`
  const movs = itens.flatMap((it) => {
    const produto = produtos[it.produtoId]
    if (!produto.revenda) {
      return [{ id: novoId(), data: v.data, materiaId: null, produtoId: it.produtoId, quantidade: -it.quantidadePacotes, tipo: 'venda', origemTipo: 'vendas', origemId: vendaId, custoUnitario: it.custoUnitario, observacao: obs, criadoEm }]
    }
    const custeio = custeioProduto(state, produto.id, { custos })
    const consumo = custeio ? custoProducao(custeio, it.quantidadePacotes).consumo.filter((c) => c.materiaId && c.quantidade > 0) : []
    if (!consumo.length) throw erro(`"${produto.nome}" é de revenda: na ficha técnica, diga qual matéria-prima sai a cada pacote vendido.`)
    return consumo.map((c) => ({ id: novoId(), data: v.data, materiaId: c.materiaId, produtoId: null, quantidade: -arred(c.quantidade, 6), tipo: 'venda', origemTipo: 'vendas', origemId: vendaId, custoUnitario: custos[c.materiaId]?.custoUnitarioBase ?? null, observacao: `${obs} · ${produto.nome}`, criadoEm }))
  })

  const lote = [
    { tabela: 'vendas', linhas: [venda] },
    { tabela: 'venda_itens', linhas: itens },
    ...(recebimentos.length ? [{ tabela: 'recebimentos', linhas: recebimentos }] : []),
    { tabela: 'movimentos_estoque', linhas: movs },
    { tabela: 'auditoria', linhas: [auditoria(substituiId ? 'corrigir' : 'registrar', 'vendas', vendaId, { clienteId: venda.clienteId, valorTotal, substituiId })] },
  ]
  return { lote, venda, itens, recebimentos }
}

function montarCancelamentoVenda(state, vendaId, motivo) {
  if (!motivo?.trim()) throw erro('Informe o motivo.')
  const venda = state.vendas.find((v) => v.id === vendaId)
  if (!venda) throw erro('Venda não encontrada.')
  if (estaEstornado(state, 'vendas', vendaId)) throw erro('Esta venda já foi cancelada.')
  const criadoEm = agora()
  const est = { id: novoId(), entidade: 'vendas', entidadeId: vendaId, motivo: motivo.trim(), criadoEm }
  const movs = state.movimentos_estoque
    .filter((m) => m.origemTipo === 'vendas' && m.origemId === vendaId)
    .map((m) => ({ ...m, id: novoId(), data: hoje(), quantidade: -m.quantidade, tipo: 'estorno', origemTipo: 'estornos', origemId: est.id, observacao: `Cancelamento da venda: ${est.motivo}`, criadoEm }))
  return {
    est,
    lote: [
      { tabela: 'estornos', linhas: [est] },
      { tabela: 'movimentos_estoque', linhas: movs },
      { tabela: 'auditoria', linhas: [auditoria('estornar', 'vendas', vendaId, { motivo: est.motivo })] },
    ],
  }
}

export async function registrarVenda(db, state, v) {
  const { lote, venda } = montarVenda(state, v)
  await db.inserirLote(lote)
  return venda
}

/** Cancela a venda: devolve os pacotes ao estoque. Fica no histórico com o motivo. */
export async function cancelarVenda(db, state, vendaId, motivo) {
  const { lote, est } = montarCancelamentoVenda(state, vendaId, motivo)
  await db.inserirLote(lote)
  return est
}

/** Corrige uma venda: cancela a original e grava a nova versão, levando os pagamentos já recebidos. */
export async function corrigirVenda(db, state, vendaId, v, motivo) {
  const cancel = montarCancelamentoVenda(state, vendaId, motivo || 'Correção')
  const fin = financeiroVendas(state)[vendaId]
  // "Vai pagar depois": tira o pagamento marcado na hora da venda (foi lançado por engano).
  // Pagamentos registrados depois, pelo botão Receber, continuam valendo.
  const anteriores = (fin?.recebimentos || []).filter((r) => v.pagamento === 'pago' || r.observacao !== 'Pago na venda')
  const { lote, venda } = montarVenda(state, v, { substituiId: vendaId, recebimentosAnteriores: anteriores })
  await db.inserirLote([...cancel.lote, ...lote])
  return venda
}

export async function registrarRecebimento(db, state, { vendaId, data, valor, forma, observacao }) {
  const venda = state.vendas.find((v) => v.id === vendaId)
  if (!venda || estaEstornado(state, 'vendas', vendaId)) throw erro('Venda não encontrada ou cancelada.')
  const v = arred(Number(valor), 2)
  if (!(v > 0)) throw erro('Informe o valor recebido.')
  if (!FORMAS.includes(forma)) throw erro('Escolha a forma de pagamento.')
  if (!data) throw erro('Informe a data do recebimento.')
  const saldo = financeiroVendas(state)[vendaId]?.saldo ?? venda.valorTotal
  if (v > saldo + 0.005) throw erro(`O valor é maior que o saldo em aberto (${saldo.toFixed(2).replace('.', ',')}).`)
  const r = { id: novoId(), vendaId, data, valor: v, forma, observacao: String(observacao || '').trim(), criadoEm: agora() }
  await db.inserirLote([
    { tabela: 'recebimentos', linhas: [r] },
    { tabela: 'auditoria', linhas: [auditoria('receber', 'recebimentos', r.id, r)] },
  ])
  return r
}

export async function cancelarRecebimento(db, state, recebimentoId, motivo) {
  if (!motivo?.trim()) throw erro('Informe o motivo.')
  if (!state.recebimentos.some((r) => r.id === recebimentoId)) throw erro('Recebimento não encontrado.')
  if (estaEstornado(state, 'recebimentos', recebimentoId)) throw erro('Este recebimento já foi cancelado.')
  const est = { id: novoId(), entidade: 'recebimentos', entidadeId: recebimentoId, motivo: motivo.trim(), criadoEm: agora() }
  await db.inserirLote([
    { tabela: 'estornos', linhas: [est] },
    { tabela: 'auditoria', linhas: [auditoria('estornar', 'recebimentos', recebimentoId, { motivo: est.motivo })] },
  ])
  return est
}

// ------------------------------------------------------- Dados da empresa

export const EMPRESA_PADRAO = {
  nomeFantasia: 'Nobre Embalagens',
  razaoSocial: '',
  cnpj: '', // CPF ou CNPJ (o nome do campo ficou "cnpj" por compatibilidade)
  inscricaoEstadual: '',
  endereco: '',
  cidade: 'Ibiúna',
  uf: 'SP',
  cep: '',
  telefone: '',
  email: '',
  pixTipo: 'cnpj',
  pixChave: '',
  pixNome: '',
  pixCidade: '',
  mensagem: 'Obrigado pela preferência!',
}

/** Dados da empresa (cabeçalho do pedido e Pix). Ficam em configuracoes, chave "empresa". */
export function dadosEmpresa(state) {
  const c = state.configuracoes.find((x) => x.chave === 'empresa')
  const e = { ...EMPRESA_PADRAO, ...(c?.valor || {}) }
  // nome: o que aparece em destaque; titular: nome legal (razão social ou pessoa física)
  return { ...e, nome: e.nomeFantasia || e.razaoSocial || 'Nobre Embalagens', titular: e.razaoSocial || e.nomeFantasia }
}

export async function salvarEmpresa(db, state, dados) {
  if (!String(dados.nomeFantasia || dados.razaoSocial || '').trim()) throw erro('Informe o nome da empresa.')
  if (dados.pixChave && !dados.pixTipo) throw erro('Escolha o tipo da chave Pix.')
  const valor = Object.fromEntries(Object.keys(EMPRESA_PADRAO).map((k) => [k, String(dados[k] ?? '').trim()]))
  const atual = state.configuracoes.find((x) => x.chave === 'empresa')
  if (atual) await db.alterar('configuracoes', atual.id, { valor })
  else await db.inserir('configuracoes', [{ id: novoId(), chave: 'empresa', valor, criadoEm: agora() }])
  await db.inserir('auditoria', [auditoria('alterar', 'configuracoes', atual?.id || 'empresa', { nome: valor.nomeFantasia || valor.razaoSocial })])
}
