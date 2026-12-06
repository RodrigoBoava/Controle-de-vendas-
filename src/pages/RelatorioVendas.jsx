import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDados } from '../lib/dados/contexto.jsx'
import { porId, recebimentosAtivos, vendasAtivas } from '../lib/dados/derivados.js'
import { numeroPedido, periodo, relatorioVendas, rotuloForma, STATUS, valoresItem } from '../lib/calc/vendas.js'
import { baixarArquivo, gerarCsv } from '../lib/planilha.js'
import { hojeISO, moeda, numero, pctFmt } from '../lib/formato.js'
import { Botao, Card, Entrada, Indicador, Pagina, Selecao, Tabela, Vazio } from '../components/ui.jsx'

const TIPOS = [
  { value: 'semana', rotulo: 'Semana' },
  { value: 'mes', rotulo: 'Mês' },
  { value: 'ano', rotulo: 'Ano' },
]

const referenciaInicial = (tipo, hoje) => (tipo === 'semana' ? hoje : tipo === 'mes' ? hoje.slice(0, 7) : hoje.slice(0, 4))

export default function RelatorioVendas() {
  const { state } = useDados()
  const hoje = hojeISO()
  const [tipo, setTipo] = useState('mes')
  const [ref, setRef] = useState(referenciaInicial('mes', hoje))

  const per = periodo(tipo, ref)
  const vendas = vendasAtivas(state)
  const rel = relatorioVendas({ vendas, recebimentos: recebimentosAtivos(state), produtos: porId(state.produtos), clientes: porId(state.clientes), per })
  const t = rel.totais
  const anos = [...new Set([hoje.slice(0, 4), ...vendas.map((v) => v.data.slice(0, 4))])].sort().reverse()
  const maiorFatia = Math.max(1, ...rel.fatias.map((f) => f.receita))
  const temUnidades = rel.produtos.some((p) => p.temUnidades)

  const sufixo = `${tipo}-${ref}`
  function exportarItens() {
    const prods = porId(state.produtos)
    const clis = porId(state.clientes)
    const linhas = vendas
      .filter((v) => v.data >= per.inicio && v.data <= per.fim)
      .sort((a, b) => a.data.localeCompare(b.data))
      .flatMap((v) => v.itens.map((i) => ({ v, i, x: valoresItem(i, v) })))
    const csv = gerarCsv(linhas, [
      { titulo: 'Data', valor: ({ v }) => v.data.split('-').reverse().join('/') },
      { titulo: 'Pedido', valor: ({ v }) => numeroPedido(v) },
      { titulo: 'Cliente', valor: ({ v }) => clis[v.clienteId]?.nome || '' },
      { titulo: 'Produto', valor: ({ i }) => prods[i.produtoId]?.nome || '' },
      { titulo: 'Quantidade', valor: ({ i }) => i.quantidade },
      { titulo: 'Unidade', valor: ({ i }) => (i.unidade === 'un' ? 'un' : 'pacote') },
      { titulo: 'Pacotes', valor: ({ i }) => i.quantidadePacotes },
      { titulo: 'Preço unitário', valor: ({ i }) => i.precoUnitario },
      { titulo: 'Faturamento (c/ desconto)', valor: ({ x }) => x.receita },
      { titulo: 'Custo', valor: ({ x }) => x.custo },
      { titulo: 'Lucro bruto', valor: ({ x }) => x.lucroBruto },
      { titulo: 'Forma de pagamento', valor: ({ v }) => rotuloForma(v.formaPagamento) },
      { titulo: 'Situação', valor: ({ v }) => STATUS[v.status]?.rotulo || '' },
      { titulo: 'Total da venda', valor: ({ v }) => v.valorTotal },
      { titulo: 'Em aberto (venda)', valor: ({ v }) => v.saldo },
    ])
    baixarArquivo(`vendas-${sufixo}.csv`, csv)
  }
  function exportarProdutos() {
    const csv = gerarCsv(rel.produtos, [
      { titulo: 'Produto', valor: (p) => p.nome },
      { titulo: 'Pacotes', valor: (p) => p.pacotes },
      { titulo: 'Unidades', valor: (p) => (p.temUnidades ? p.unidades : '') },
      { titulo: 'Faturamento', valor: (p) => p.receita },
      { titulo: 'Preço médio por pacote', valor: (p) => p.precoMedioPacote },
      { titulo: 'Custo', valor: (p) => p.custo },
      { titulo: 'Lucro bruto', valor: (p) => p.lucroBruto },
      { titulo: 'Margem %', valor: (p) => p.margemPct },
      { titulo: '% do total', valor: (p) => p.participacaoPct },
    ])
    baixarArquivo(`resumo-produtos-${sufixo}.csv`, csv)
  }

  function trocarTipo(novo) {
    setTipo(novo)
    // Mantém o mesmo momento ao trocar (ex.: do mês de março para a semana de 1º de março).
    const base = tipo === 'semana' ? per.inicio : tipo === 'mes' ? `${ref}-01` : ref === hoje.slice(0, 4) ? hoje : `${ref}-01-01`
    setRef(novo === 'semana' ? base : novo === 'mes' ? base.slice(0, 7) : base.slice(0, 4))
  }

  return (
    <Pagina titulo="Relatório de vendas" descricao="Quanto foi vendido de cada produto no período: pacotes, faturamento, custo e lucro. Vendas canceladas não entram.">
      {/* Período */}
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 sm:w-72">
            {TIPOS.map((x) => (
              <button key={x.value} type="button" onClick={() => trocarTipo(x.value)} className={`min-h-10 rounded-md text-sm font-medium ${tipo === x.value ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'}`}>
                {x.rotulo}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setRef(per.anterior)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-lg text-slate-600 sm:h-9 sm:w-9" aria-label="Período anterior">
              ‹
            </button>
            <div className="min-w-0 flex-1 sm:w-52 sm:flex-none">
              {tipo === 'semana' && <Entrada type="date" value={ref} onChange={(e) => e.target.value && setRef(e.target.value)} aria-label="Escolher um dia da semana" />}
              {tipo === 'mes' && <Entrada type="month" value={ref} onChange={(e) => e.target.value && setRef(e.target.value)} aria-label="Escolher o mês" />}
              {tipo === 'ano' && <Selecao vazio={null} opcoes={[...new Set([...anos, ref])].sort().reverse().map((a) => ({ value: a, label: a }))} value={ref} onChange={(e) => setRef(e.target.value)} aria-label="Escolher o ano" />}
            </div>
            <button type="button" onClick={() => setRef(per.proximo)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-lg text-slate-600 sm:h-9 sm:w-9" aria-label="Próximo período">
              ›
            </button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-lg font-semibold text-slate-900">{per.rotulo}</p>
          {t.vendas > 0 && (
            <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
              <Botao variante="secundario" onClick={exportarItens}>
                Excel: vendas
              </Botao>
              <Botao variante="secundario" onClick={exportarProdutos}>
                Excel: por produto
              </Botao>
            </div>
          )}
        </div>
      </Card>

      <div className="grade-indicadores grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Indicador rotulo="Faturamento" valor={moeda(t.receita, 2)} detalhe={`${t.vendas} ${t.vendas === 1 ? 'venda' : 'vendas'} · ticket médio ${moeda(t.ticketMedio, 2)}`} />
        <Indicador rotulo="Lucro bruto" valor={moeda(t.lucroBruto, 2)} cor={t.lucroBruto < 0 ? 'text-red-600' : 'text-emerald-700'} detalhe={`margem ${pctFmt(t.margemPct)}`} />
        <Indicador rotulo="Pacotes vendidos" valor={numero(t.pacotes, 1)} detalhe={t.unidades ? `${numero(t.unidades, 0)} unidades` : null} />
        <Indicador rotulo="A receber (deste período)" valor={moeda(t.aReceber, 2)} cor={t.aReceber > 0 ? 'text-indigo-700' : 'text-slate-900'} detalhe={`recebido no período: ${moeda(t.recebidoNoPeriodo, 2)}`} />
      </div>

      {!t.vendas ? (
        <Vazio>
          Nenhuma venda em {per.rotulo.toLowerCase()}. <Link to="/vendas" className="text-indigo-600 underline">Registrar venda</Link>
        </Vazio>
      ) : (
        <>
          <Card titulo="Por produto">
            <Tabela
              linhas={rel.produtos}
              chave={(p) => p.produtoId}
              colunas={[
                { titulo: 'Produto', valor: (p) => <span className="font-medium">{p.nome}</span> },
                { titulo: 'Pacotes', direita: true, valor: (p) => numero(p.pacotes, 1) },
                ...(temUnidades ? [{ titulo: 'Unidades', direita: true, valor: (p) => (p.temUnidades ? numero(p.unidades, 0) : '—') }] : []),
                { titulo: 'Faturamento', direita: true, valor: (p) => <strong>{moeda(p.receita, 2)}</strong> },
                { titulo: 'Preço médio/pct', direita: true, valor: (p) => moeda(p.precoMedioPacote, 2) },
                { titulo: 'Custo', direita: true, valor: (p) => moeda(p.custo, 2) },
                { titulo: 'Lucro bruto', direita: true, valor: (p) => <span className={p.lucroBruto < 0 ? 'text-red-600' : 'text-emerald-700'}>{moeda(p.lucroBruto, 2)}</span> },
                { titulo: 'Margem', direita: true, valor: (p) => pctFmt(p.margemPct) },
                { titulo: '% do total', direita: true, valor: (p) => pctFmt(p.participacaoPct) },
              ]}
              rodapeCelular={
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  <dt className="text-slate-500">Total faturado</dt>
                  <dd className="text-right font-semibold tabular-nums">{moeda(t.receita, 2)}</dd>
                  <dt className="text-slate-500">Pacotes</dt>
                  <dd className="text-right tabular-nums">{numero(t.pacotes, 1)}</dd>
                  <dt className="text-slate-500">Custo</dt>
                  <dd className="text-right tabular-nums">{moeda(t.custo, 2)}</dd>
                  <dt className="text-slate-500">Lucro bruto</dt>
                  <dd className="text-right font-semibold tabular-nums text-emerald-700">
                    {moeda(t.lucroBruto, 2)} ({pctFmt(t.margemPct)})
                  </dd>
                </dl>
              }
              rodape={
                <tr>
                  <td className="px-5 py-2.5">Total</td>
                  <td className="px-5 py-2.5 text-right tabular-nums">{numero(t.pacotes, 1)}</td>
                  {temUnidades && <td className="px-5 py-2.5 text-right tabular-nums">{numero(t.unidades, 0)}</td>}
                  <td className="px-5 py-2.5 text-right tabular-nums">{moeda(t.receita, 2)}</td>
                  <td />
                  <td className="px-5 py-2.5 text-right tabular-nums">{moeda(t.custo, 2)}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums">{moeda(t.lucroBruto, 2)}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums">{pctFmt(t.margemPct)}</td>
                  <td />
                </tr>
              }
            />
            <div className="mt-4 grid grid-cols-1 gap-1 border-t border-slate-100 pt-3 text-sm text-slate-600 sm:grid-cols-2">
              <p>
                Impostos e despesas estimados (cadastro de cada produto): <strong>{moeda(t.impostos + t.despesas, 2)}</strong>
              </p>
              <p>
                Lucro líquido estimado: <strong className={t.lucroLiquido < 0 ? 'text-red-600' : 'text-emerald-700'}>{moeda(t.lucroLiquido, 2)}</strong> ({pctFmt(t.margemLiquidaPct)})
              </p>
              {t.frete > 0 && (
                <p>
                  Frete cobrado dos clientes: <strong>{moeda(t.frete, 2)}</strong>
                </p>
              )}
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card titulo={tipo === 'ano' ? 'Mês a mês' : tipo === 'mes' ? 'Semana a semana' : 'Dia a dia'}>
              <ul className="space-y-2 text-sm">
                {rel.fatias.map((f) => (
                  <li key={f.inicio}>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">{f.rotulo}</span>
                      <span className="tabular-nums">
                        <strong>{moeda(f.receita, 2)}</strong> <span className="text-xs text-slate-400">{numero(f.pacotes, 1)} pct</span>
                      </span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100">
                      <div className="h-2 rounded-full bg-indigo-500" style={{ width: `${(f.receita / maiorFatia) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </Card>

            <div className="space-y-5">
              <Card titulo="Recebido por forma de pagamento">
                {rel.formas.length ? (
                  <ul className="space-y-1 text-sm">
                    {rel.formas.map((f) => (
                      <li key={f.forma} className="flex justify-between">
                        <span>{rotuloForma(f.forma)}</span>
                        <strong className="tabular-nums">{moeda(f.valor, 2)}</strong>
                      </li>
                    ))}
                    <li className="flex justify-between border-t border-slate-200 pt-1 font-semibold">
                      <span>Total recebido</span>
                      <span className="tabular-nums">{moeda(t.recebidoNoPeriodo, 2)}</span>
                    </li>
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500">Nenhum pagamento recebido no período.</p>
                )}
              </Card>
              <Card titulo="Clientes que mais compraram">
                <ul className="space-y-1 text-sm">
                  {rel.clientes.slice(0, 8).map((c) => (
                    <li key={c.clienteId} className="flex justify-between gap-2">
                      <span className="min-w-0 truncate">
                        {c.nome} <span className="text-xs text-slate-400">{c.vendas} venda(s)</span>
                      </span>
                      <span className="shrink-0 tabular-nums">
                        <strong>{moeda(c.receita, 2)}</strong>
                        {c.aReceber > 0.005 && <span className="block text-right text-xs text-indigo-700">falta {moeda(c.aReceber, 2)}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </div>
        </>
      )}
    </Pagina>
  )
}
