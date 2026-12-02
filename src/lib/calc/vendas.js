// Vendas: formas de pagamento, situação do pagamento, períodos e relatório por produto.
// Funções puras (sem banco): recebem listas e devolvem números.

export const FORMAS_PAGAMENTO = [
  { value: 'pix', label: 'Pix' },
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'cartao_debito', label: 'Cartão de débito' },
  { value: 'cartao_credito', label: 'Cartão de crédito' },
  { value: 'boleto', label: 'Boleto' },
  { value: 'transferencia', label: 'Transferência' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'outro', label: 'Outro' },
]
const FORMA_ROT = Object.fromEntries(FORMAS_PAGAMENTO.map((f) => [f.value, f.label]))
export const rotuloForma = (f) => FORMA_ROT[f] || f || '—'

export const STATUS = {
  pago: { rotulo: 'Pago', cor: 'verde' },
  parcial: { rotulo: 'Pago em parte', cor: 'amarelo' },
  a_receber: { rotulo: 'A receber', cor: 'azul' },
  vencido: { rotulo: 'Vencido', cor: 'vermelho' },
}

const CENTAVO = 0.005

/** Situação do pagamento de uma venda. `hoje` em 'AAAA-MM-DD'. */
export function statusPagamento({ total, recebido, vencimento, hoje }) {
  const saldo = Math.max(0, total - recebido)
  if (saldo <= CENTAVO) return 'pago'
  if (vencimento && hoje && vencimento < hoje) return 'vencido'
  if (recebido > CENTAVO) return 'parcial'
  return 'a_receber'
}

// ------------------------------------------------------------------ Datas
// Datas como texto 'AAAA-MM-DD' e contas em UTC: não sofrem com fuso nem horário de verão.

const paraData = (iso) => {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d))
}
const paraIso = (dt) => dt.toISOString().slice(0, 10)
export const somarDias = (iso, n) => {
  const d = paraData(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return paraIso(d)
}
/** Segunda-feira da semana da data. */
export const inicioSemana = (iso) => somarDias(iso, -((paraData(iso).getUTCDay() + 6) % 7))
const ultimoDiaMes = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate()
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const dm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/**
 * Período do relatório.
 *   tipo 'semana' -> referencia 'AAAA-MM-DD' (qualquer dia da semana; semana de segunda a domingo)
 *   tipo 'mes'    -> referencia 'AAAA-MM'
 *   tipo 'ano'    -> referencia 'AAAA'
 * Devolve início/fim (inclusive), rótulo, referências do período anterior/seguinte
 * e as "fatias" para a evolução (dias da semana, semanas do mês ou meses do ano).
 */
export function periodo(tipo, referencia) {
  if (tipo === 'semana') {
    const inicio = inicioSemana(referencia)
    const fim = somarDias(inicio, 6)
    const fatias = Array.from({ length: 7 }, (_, i) => {
      const d = somarDias(inicio, i)
      return { inicio: d, fim: d, rotulo: `${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'][i]} ${dm(d)}` }
    })
    return { tipo, inicio, fim, rotulo: `Semana de ${dm(inicio)} a ${dm(fim)}/${fim.slice(0, 4)}`, anterior: somarDias(inicio, -7), proximo: somarDias(inicio, 7), fatias }
  }
  if (tipo === 'mes') {
    const [a, m] = referencia.split('-').map(Number)
    const mm = String(m).padStart(2, '0')
    const inicio = `${a}-${mm}-01`
    const fim = `${a}-${mm}-${String(ultimoDiaMes(a, m)).padStart(2, '0')}`
    // Semanas do mês (segunda a domingo), cortadas nos limites do mês.
    const fatias = []
    let s = inicio
    while (s <= fim) {
      const fimSemana = somarDias(inicioSemana(s), 6)
      const f = fimSemana < fim ? fimSemana : fim
      fatias.push({ inicio: s, fim: f, rotulo: `${dm(s)} a ${dm(f)}` })
      s = somarDias(f, 1)
    }
    const ant = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`
    const prox = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`
    return { tipo, inicio, fim, rotulo: `${MESES[m - 1][0].toUpperCase()}${MESES[m - 1].slice(1)} de ${a}`, anterior: ant, proximo: prox, fatias }
  }
  const a = Number(referencia)
  const fatias = MESES_CURTOS.map((nome, i) => {
    const mm = String(i + 1).padStart(2, '0')
    return { inicio: `${a}-${mm}-01`, fim: `${a}-${mm}-${String(ultimoDiaMes(a, i + 1)).padStart(2, '0')}`, rotulo: nome }
  })
  return { tipo: 'ano', inicio: `${a}-01-01`, fim: `${a}-12-31`, rotulo: `Ano de ${a}`, anterior: String(a - 1), proximo: String(a + 1), fatias }
}

// ---------------------------------------------------------- Valores do item

/**
 * Receita, custo e lucro de um item de venda.
 * O desconto da venda é dividido entre os itens na proporção do valor de cada um.
 * Lucro bruto  = receita líquida − custo de produção
 * Lucro líquido= lucro bruto − impostos − despesas variáveis − frete de entrega (por pacote)
 */
export function valoresItem(item, venda) {
  const bruto = Number(item.valorTotal) || 0
  const fatorDesc = venda.valorProdutos > 0 ? (Number(venda.desconto) || 0) / venda.valorProdutos : 0
  const receita = bruto * (1 - fatorDesc)
  const custo = Number(item.custoTotal) || 0
  const impostos = receita * ((Number(item.impostosPct) || 0) / 100)
  const despesas = receita * ((Number(item.despesasVarPct) || 0) / 100) + (Number(item.fretePorPacote) || 0) * (Number(item.quantidadePacotes) || 0)
  const lucroBruto = receita - custo
  return { receita, custo, impostos, despesas, lucroBruto, lucroLiquido: lucroBruto - impostos - despesas }
}

// ---------------------------------------------------------------- Relatório

/**
 * Relatório do período.
 * vendas: vendas ATIVAS (sem as canceladas), cada uma com `itens` e `recebido`.
 * recebimentos: recebimentos ATIVOS (para "recebido no período" por forma de pagamento).
 */
export function relatorioVendas({ vendas, recebimentos = [], produtos = {}, clientes = {}, per }) {
  const noPeriodo = (d) => d >= per.inicio && d <= per.fim
  const doPeriodo = vendas.filter((v) => noPeriodo(v.data))

  const porProduto = {}
  const porCliente = {}
  const fatias = per.fatias.map((f) => ({ ...f, receita: 0, lucroBruto: 0, pacotes: 0, vendas: 0 }))
  const tot = { receita: 0, custo: 0, lucroBruto: 0, lucroLiquido: 0, impostos: 0, despesas: 0, frete: 0, pacotes: 0, unidades: 0, vendas: doPeriodo.length, aReceber: 0, valorTotal: 0 }

  for (const v of doPeriodo) {
    tot.frete += Number(v.frete) || 0
    tot.valorTotal += Number(v.valorTotal) || 0
    tot.aReceber += Math.max(0, (Number(v.valorTotal) || 0) - (v.recebido || 0))
    const fatia = fatias.find((f) => v.data >= f.inicio && v.data <= f.fim)
    if (fatia) fatia.vendas += 1
    const cli = (porCliente[v.clienteId] ||= { clienteId: v.clienteId, nome: clientes[v.clienteId]?.nome || '—', receita: 0, vendas: 0, aReceber: 0 })
    cli.vendas += 1
    cli.aReceber += Math.max(0, (Number(v.valorTotal) || 0) - (v.recebido || 0))
    for (const it of v.itens || []) {
      const x = valoresItem(it, v)
      const unidades = it.unidadesPorPacote ? it.quantidadePacotes * it.unidadesPorPacote : null
      const p = (porProduto[it.produtoId] ||= { produtoId: it.produtoId, nome: produtos[it.produtoId]?.nome || '—', pacotes: 0, unidades: 0, temUnidades: false, receita: 0, custo: 0, lucroBruto: 0, lucroLiquido: 0, vendas: new Set() })
      p.pacotes += it.quantidadePacotes
      if (unidades !== null) {
        p.unidades += unidades
        p.temUnidades = true
      }
      p.receita += x.receita
      p.custo += x.custo
      p.lucroBruto += x.lucroBruto
      p.lucroLiquido += x.lucroLiquido
      p.vendas.add(v.id)
      cli.receita += x.receita
      tot.receita += x.receita
      tot.custo += x.custo
      tot.lucroBruto += x.lucroBruto
      tot.lucroLiquido += x.lucroLiquido
      tot.impostos += x.impostos
      tot.despesas += x.despesas
      tot.pacotes += it.quantidadePacotes
      if (unidades !== null) tot.unidades += unidades
      if (fatia) {
        fatia.receita += x.receita
        fatia.lucroBruto += x.lucroBruto
        fatia.pacotes += it.quantidadePacotes
      }
    }
  }

  const produtosLista = Object.values(porProduto)
    .map((p) => ({
      ...p,
      vendas: p.vendas.size,
      margemPct: p.receita ? (p.lucroBruto / p.receita) * 100 : null,
      participacaoPct: tot.receita ? (p.receita / tot.receita) * 100 : null,
      precoMedioPacote: p.pacotes ? p.receita / p.pacotes : null,
    }))
    .sort((a, b) => b.receita - a.receita)

  const porForma = {}
  let recebidoNoPeriodo = 0
  for (const r of recebimentos) {
    if (!noPeriodo(r.data)) continue
    porForma[r.forma] = (porForma[r.forma] || 0) + Number(r.valor)
    recebidoNoPeriodo += Number(r.valor)
  }

  return {
    per,
    totais: {
      ...tot,
      margemPct: tot.receita ? (tot.lucroBruto / tot.receita) * 100 : null,
      margemLiquidaPct: tot.receita ? (tot.lucroLiquido / tot.receita) * 100 : null,
      ticketMedio: tot.vendas ? tot.valorTotal / tot.vendas : null,
      recebidoNoPeriodo,
    },
    produtos: produtosLista,
    clientes: Object.values(porCliente).sort((a, b) => b.receita - a.receita),
    formas: Object.entries(porForma)
      .map(([forma, valor]) => ({ forma, valor }))
      .sort((a, b) => b.valor - a.valor),
    fatias,
  }
}

/** Número exibido no pedido: o informado na venda ou um gerado da data + id (ex.: 261201-3F2A). */
export function numeroPedido(v) {
  return v.numero || `${v.data.replaceAll('-', '').slice(2)}-${v.id.slice(0, 4).toUpperCase()}`
}
