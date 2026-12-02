import { useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useDados } from '../lib/dados/contexto.jsx'
import { impactoDoItem, itensCompra } from '../lib/dados/derivados.js'
import { linhaDoTempo, serieMensal } from '../lib/calc/historico.js'
import { moeda, numero, dataFmt, pctFmt, variacaoFmt } from '../lib/formato.js'
import { Campo, Card, Etiqueta, Linha, Pagina, Selecao, Tabela, Vazio } from '../components/ui.jsx'

const corVar = (v) => (v > 0 ? 'text-red-600' : v < 0 ? 'text-emerald-700' : '')
const mesFmt = (m) => {
  const [a, mm] = m.split('-')
  return `${mm}/${a.slice(2)}`
}

export default function HistoricoCustos() {
  const { state } = useDados()
  const [materiaId, setMateriaId] = useState(state.materias_primas[0]?.id || '')
  const [itemSel, setItemSel] = useState(null)
  const materia = state.materias_primas.find((m) => m.id === materiaId)
  const todos = itensCompra(state)
  const tempo = linhaDoTempo(todos.filter((i) => i.materiaId === materiaId))
  const sel = tempo.find((t) => t.id === itemSel) || tempo.at(-1)
  const impacto = sel ? impactoDoItem(state, sel) : []
  const ehPapel = materia?.tipo === 'papel'
  const un = materia?.unidadeBase === 'disco' ? 'disco' : ehPapel ? 'folha' : materia?.unidadeBase

  const serie = serieMensal(tempo, 'custoUnitarioBase').map((s, i) => ({ ...s, kg: serieMensal(tempo.map((t) => ({ ...t, campoPeso: t.pesoKg || t.quantidadeBase })), 'custoPorKg')[i]?.valor }))

  return (
    <Pagina titulo="Histórico de custos" descricao="Evolução do custo de cada matéria-prima, compra a compra, e o impacto de cada alteração no custo e na margem dos produtos. Vendas e produções antigas mantêm o custo da época.">
      <Card>
        <Campo rotulo="Matéria-prima" className="max-w-md">
          <Selecao opcoes={state.materias_primas.filter((m) => !m.excluidoEm).sort((a, b) => a.nome.localeCompare(b.nome)).map((m) => ({ value: m.id, label: m.ativo === false ? `${m.nome} (arquivada)` : m.nome }))} value={materiaId} onChange={(e) => { setMateriaId(e.target.value); setItemSel(null) }} />
        </Campo>
      </Card>
      {!tempo.length ? (
        <Vazio>Nenhuma compra desta matéria-prima.</Vazio>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card titulo={`Compra de ${dataFmt(sel.data)} × compra anterior`}>
              {sel.anterior ? (
                <div className="text-sm">
                  <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-1 text-xs font-semibold uppercase text-slate-500">
                    <span />
                    <span className="text-right">Antes ({dataFmt(sel.anterior.data)})</span>
                    <span className="text-right">Agora</span>
                  </div>
                  {[
                    ['Fornecedor', sel.anterior.fornecedorNome, sel.fornecedorNome],
                    [`Preço pago (por ${sel.unidade})`, moeda(sel.anterior.precoUnitario, 4), moeda(sel.precoUnitario, 4)],
                    [`Custo efetivo por ${un}`, moeda(sel.anterior.custoUnitarioBase, 4), moeda(sel.custoUnitarioBase, 4)],
                    ['Custo efetivo por kg', moeda(sel.anterior.custoPorKg, 4), moeda(sel.custoPorKg, 4)],
                  ].map(([r, a, b]) => (
                    <div key={r} className="grid grid-cols-3 gap-2 py-1">
                      <span className="text-slate-600">{r}</span>
                      <span className="text-right tabular-nums">{a}</span>
                      <span className="text-right tabular-nums">{b}</span>
                    </div>
                  ))}
                  <div className="mt-2 border-t border-slate-200 pt-2">
                    <Linha rotulo="Variação do custo" valor={<span className={`font-semibold ${corVar(sel.variacaoPct)}`}>{variacaoFmt(sel.variacaoPct)}</span>} />
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-500">Primeira compra registrada — custo por {un}: {moeda(sel.custoUnitarioBase, 4)}.</p>
              )}
            </Card>
            <Card titulo="Evolução mensal (média ponderada)">
              <div className="h-56">
                <ResponsiveContainer>
                  <LineChart data={serie} margin={{ left: 0, right: 10, top: 5 }}>
                    <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
                    <XAxis dataKey="mes" tickFormatter={mesFmt} fontSize={12} />
                    <YAxis fontSize={12} tickFormatter={(v) => numero(v, 2)} width={50} domain={['auto', 'auto']} />
                    <Tooltip formatter={(v, n) => [moeda(v, 4), n === 'kg' ? 'por kg' : `por ${un}`]} labelFormatter={mesFmt} />
                    <Line isAnimationActive={false} type="monotone" dataKey="valor" name="valor" stroke="#4f46e5" strokeWidth={2} dot />
                    {ehPapel && <Line isAnimationActive={false} type="monotone" dataKey="kg" name="kg" stroke="#94a3b8" strokeWidth={2} dot />}
                  </LineChart>
                </ResponsiveContainer>
              </div>
              {ehPapel && <p className="text-xs text-slate-500">Roxo: custo por {un} · Cinza: custo por kg</p>}
            </Card>
          </div>

          <Card titulo={`Impacto da compra de ${dataFmt(sel.data)} nos produtos (preço de venda atual)`}>
            <Tabela
              linhas={impacto.map((x) => ({ ...x, id: x.produto.id }))}
              vazio="Nenhum produto usa esta matéria-prima na ficha atual."
              colunas={[
                { titulo: 'Produto', valor: (x) => x.produto.nome },
                { titulo: 'Custo/pct antes', direita: true, valor: (x) => moeda(x.custoAntes, 4) },
                { titulo: 'Custo/pct depois', direita: true, valor: (x) => moeda(x.custoDepois, 4) },
                { titulo: 'Impacto', direita: true, valor: (x) => (x.custoAntes !== null ? <span className={corVar(x.custoDepois - x.custoAntes)}>{moeda(x.custoDepois - x.custoAntes, 4)} ({variacaoFmt(((x.custoDepois - x.custoAntes) / x.custoAntes) * 100)})</span> : '—') },
                { titulo: 'Lucro/pct antes', direita: true, valor: (x) => moeda(x.lucroAntes, 2) },
                { titulo: 'Lucro/pct depois', direita: true, valor: (x) => moeda(x.lucroDepois, 2) },
                { titulo: 'Margem antes', direita: true, valor: (x) => pctFmt(x.margemAntes) },
                { titulo: 'Margem depois', direita: true, valor: (x) => <strong>{pctFmt(x.margemDepois)}</strong> },
              ]}
            />
          </Card>

          <Card titulo="Todas as compras (clique para ver o impacto)">
            <Tabela
              linhas={[...tempo].reverse()}
              aoClicar={(t) => setItemSel(t.id)}
              colunas={[
                { titulo: 'Data', valor: (t) => <>{dataFmt(t.data)} {t.id === sel.id && <Etiqueta cor="azul">selecionada</Etiqueta>}</> },
                { titulo: 'Fornecedor', valor: (t) => t.fornecedorNome },
                { titulo: 'NF', valor: (t) => t.numeroNf || 's/n' },
                { titulo: 'Quantidade', direita: true, valor: (t) => `${numero(t.quantidade, 2)} ${t.unidade}` },
                { titulo: 'Preço pago', direita: true, valor: (t) => `${moeda(t.precoUnitario, 4)}/${t.unidade}` },
                { titulo: `Custo/${un}`, direita: true, valor: (t) => moeda(t.custoUnitarioBase, 4) },
                { titulo: 'Custo/kg', direita: true, valor: (t) => moeda(t.custoPorKg, 4) },
                { titulo: 'Variação', direita: true, valor: (t) => <span className={corVar(t.variacaoPct)}>{variacaoFmt(t.variacaoPct)}</span> },
              ]}
            />
          </Card>
        </>
      )}
    </Pagina>
  )
}
