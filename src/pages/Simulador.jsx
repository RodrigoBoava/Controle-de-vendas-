import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useDados } from '../lib/dados/contexto.jsx'
import { custeioProduto, custosVigentes, precoAtual, ativos } from '../lib/dados/derivados.js'
import { simularCenario, compararCenarios } from '../lib/calc/simulador.js'
import { moeda, numero, pctFmt } from '../lib/formato.js'
import { Botao, Campo, Card, Entrada, Etiqueta, Numero, Pagina, Selecao, Vazio } from '../components/ui.jsx'

const AJUSTES_ZERO = { papelPct: '', plasticoPct: '', envelopePct: '', outrosMateriaisPct: '', energiaPct: '', maoDeObraPct: '', fretePct: '', desperdicioPct: '' }

function cenariosPadrao(preco) {
  const p = Number(preco) || 0
  return [
    { nome: 'Conservador', quantidade: 100, preco: p, descontoPct: '' },
    { nome: 'Intermediário', quantidade: 500, preco: p, descontoPct: '' },
    { nome: 'Otimista', quantidade: 1000, preco: p, descontoPct: '' },
  ]
}

export default function Simulador() {
  const { state } = useDados()
  const custos = custosVigentes(state)
  // Abre já com o primeiro produto fabricado que tem ficha técnica, para não começar em branco.
  const [produtoId, setProdutoId] = useState(() => ativos(state.produtos).find((p) => !p.revenda && custeioProduto(state, p.id, { custos }))?.id || '')
  const [ajustes, setAjustes] = useState(AJUSTES_ZERO)
  const [despesasFixas, setDespesasFixas] = useState('')
  const [cenarios, setCenarios] = useState(() => (produtoId ? cenariosPadrao(precoAtual(state, produtoId)?.preco) : []))

  const produto = state.produtos.find((p) => p.id === produtoId)
  const ajustesNum = useMemo(() => {
    const a = {}
    for (const [k, v] of Object.entries(ajustes)) if (v !== '' && k !== 'fretePct') a[k] = Number(v)
    return a
  }, [ajustes])

  const base = produto ? custeioProduto(state, produto.id, { custos }) : null
  const ajustado = produto ? custeioProduto(state, produto.id, { custos, ajustes: ajustesNum }) : null
  const frete = (Number(produto?.fretePorPacote) || 0) * (1 + (Number(ajustes.fretePct) || 0) / 100)

  const resultados = ajustado
    ? cenarios.map((c) =>
        simularCenario({
          quantidade: Number(c.quantidade) || 0,
          preco: Number(c.preco) || 0,
          descontoPct: Number(c.descontoPct) || 0,
          custoPacote: ajustado.custoPorPacote,
          impostosPct: Number(produto.impostosPct) || 0,
          despesasVarPct: Number(produto.despesasVarPct) || 0,
          fretePorPacote: frete,
          despesasFixas: Number(despesasFixas) || 0,
        }),
      )
    : []
  const melhores = compararCenarios(resultados)

  function escolher(id) {
    setProdutoId(id)
    setCenarios(cenariosPadrao(precoAtual(state, id)?.preco))
  }
  const setCen = (i, campos) => setCenarios(cenarios.map((c, j) => (j === i ? { ...c, ...campos } : c)))

  const LINHAS = [
    ['Faturamento', 'faturamento', 'maiorFaturamento'],
    ['(−) Impostos', 'impostos'],
    ['(−) Custo de produção', 'custoProducao'],
    ['= Lucro bruto', 'lucroBruto'],
    ['(−) Despesas variáveis + frete', 'despesasVariaveis'],
    ['= Margem de contribuição', 'margemContribuicao'],
    ['(−) Despesas fixas', 'despesasFixas'],
    ['= Lucro líquido estimado', 'lucroLiquido', 'maiorLucro'],
  ]

  return (
    <Pagina titulo="Simulador de preços e lucratividade" descricao="Ferramenta de planejamento: não altera estoque, não registra vendas e não muda nenhum custo real.">
      <Card>
        <Campo rotulo="Produto" className="max-w-md">
          <Selecao opcoes={ativos(state.produtos).map((p) => ({ value: p.id, label: p.nome }))} value={produtoId} onChange={(e) => escolher(e.target.value)} />
        </Campo>
      </Card>
      {produto && !base && <Vazio>Este produto não tem ficha técnica.</Vazio>}
      {base && !base.completo && <Vazio>O custo deste produto está incompleto: {base.pendencias.join('; ')}</Vazio>}
      {base?.completo && (
        <>
          <Card titulo="Variações de custo (em relação a hoje)">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 lg:grid-cols-8">
              {[
                ['papelPct', 'Papel (%)'],
                ['plasticoPct', 'Plástico (%)'],
                ['envelopePct', 'Envelope (%)'],
                ['outrosMateriaisPct', 'Outros insumos (%)'],
                ['energiaPct', 'Energia (%)'],
                ['maoDeObraPct', 'Mão de obra (%)'],
                ['fretePct', 'Frete entrega (%)'],
                ['desperdicioPct', 'Desperdício (% abs.)'],
              ].map(([k, r]) => (
                <Campo key={k} rotulo={r}>
                  <Numero value={ajustes[k]} onChange={(v) => setAjustes({ ...ajustes, [k]: v })} placeholder={k === 'desperdicioPct' ? 'da ficha' : '0'} />
                </Campo>
              ))}
              <Campo rotulo="Despesas fixas (R$)" ajuda="Opcional">
                <Numero value={despesasFixas} onChange={setDespesasFixas} />
              </Campo>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
              <span>
                Custo/pacote hoje: <strong>{moeda(base.custoPorPacote, 4)}</strong>
              </span>
              <span>
                Simulado: <strong className={ajustado.custoPorPacote > base.custoPorPacote ? 'text-red-600' : ''}>{moeda(ajustado.custoPorPacote, 4)}</strong>
              </span>
              <span>Frete/pacote: {moeda(frete, 2)}</span>
              <Botao variante="fantasma" onClick={() => setAjustes(AJUSTES_ZERO)}>
                Zerar variações
              </Botao>
            </div>
          </Card>

          <Card titulo="Cenários" acoes={<Botao variante="fantasma" onClick={() => setCenarios([...cenarios, { nome: `Cenário ${cenarios.length + 1}`, quantidade: 100, preco: cenarios[0]?.preco || '', descontoPct: '' }])}>+ Cenário</Botao>}>
            <div className="-mx-5 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="px-5 py-2 text-left font-medium" />
                    {cenarios.map((c, i) => (
                      <th key={i} className="min-w-40 px-3 py-2 text-right font-medium">
                        <Entrada className="text-right font-semibold" value={c.nome} onChange={(e) => setCen(i, { nome: e.target.value })} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['Quantidade (pacotes)', 'quantidade'],
                    ['Preço por pacote (R$)', 'preco'],
                    ['Desconto ao cliente (%)', 'descontoPct'],
                  ].map(([r, k]) => (
                    <tr key={k} className="border-b border-slate-100 bg-slate-50">
                      <td className="px-5 py-1.5 text-slate-600">{r}</td>
                      {cenarios.map((c, i) => (
                        <td key={i} className="px-3 py-1.5">
                          <Numero className="text-right" value={c[k]} onChange={(v) => setCen(i, { [k]: v })} />
                        </td>
                      ))}
                    </tr>
                  ))}
                  {LINHAS.map(([r, k, melhor]) => (
                    <tr key={k} className={`border-b border-slate-100 ${r.startsWith('=') ? 'font-semibold' : ''}`}>
                      <td className="px-5 py-2">{r}</td>
                      {resultados.map((res, i) => (
                        <td key={i} className={`px-3 py-2 text-right tabular-nums ${res[k] < 0 ? 'text-red-600' : ''}`}>
                          {moeda(res[k], 2)} {melhor && melhores[melhor] === i && resultados.length > 1 && <Etiqueta cor="verde">maior</Etiqueta>}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr className="border-b border-slate-100">
                    <td className="px-5 py-2">Margem de contribuição %</td>
                    {resultados.map((res, i) => (
                      <td key={i} className="px-3 py-2 text-right tabular-nums">{pctFmt(res.margemContribuicaoPct)}</td>
                    ))}
                  </tr>
                  <tr className="font-semibold">
                    <td className="px-5 py-2">Margem de lucro %</td>
                    {resultados.map((res, i) => (
                      <td key={i} className={`px-3 py-2 text-right tabular-nums ${res.margemLucroPct < 0 ? 'text-red-600' : ''}`}>
                        {pctFmt(res.margemLucroPct)} {melhores.melhorMargem === i && resultados.length > 1 && <Etiqueta cor="verde">melhor</Etiqueta>}
                      </td>
                    ))}
                  </tr>
                  {Number(despesasFixas) > 0 && (
                    <tr>
                      <td className="px-5 py-2 text-slate-600">Ponto de equilíbrio</td>
                      {resultados.map((res, i) => (
                        <td key={i} className="px-3 py-2 text-right tabular-nums">{res.pontoEquilibrio === null ? 'nunca' : `${numero(res.pontoEquilibrio)} pct`}</td>
                      ))}
                    </tr>
                  )}
                  <tr>
                    <td className="px-5 py-2" />
                    {cenarios.map((_, i) => (
                      <td key={i} className="px-3 py-2 text-right">
                        {cenarios.length > 1 && (
                          <button className="text-xs text-red-600 hover:underline" onClick={() => setCenarios(cenarios.filter((_, j) => j !== i))}>
                            remover
                          </button>
                        )}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>

          {resultados.length > 0 && (
            <Card titulo="Comparação">
              <div className="h-72">
                <ResponsiveContainer>
                  <BarChart data={resultados.map((r, i) => ({ nome: cenarios[i].nome, Faturamento: r.faturamento, 'Custo de produção': r.custoProducao, 'Lucro líquido': r.lucroLiquido }))}>
                    <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
                    <XAxis dataKey="nome" fontSize={12} />
                    <YAxis fontSize={12} tickFormatter={(v) => numero(v, 0)} width={70} />
                    <Tooltip formatter={(v) => moeda(v, 2)} />
                    <Legend />
                    <Bar isAnimationActive={false} dataKey="Faturamento" fill="#4f46e5" />
                    <Bar isAnimationActive={false} dataKey="Custo de produção" fill="#94a3b8" />
                    <Bar isAnimationActive={false} dataKey="Lucro líquido" fill="#10b981" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
        </>
      )}
    </Pagina>
  )
}
