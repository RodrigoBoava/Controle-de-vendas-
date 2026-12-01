import { useState } from 'react'
import { useDados } from '../lib/dados/contexto.jsx'
import { salvarFicha } from '../lib/dados/servicos.js'
import { custosVigentes, custeioProduto, fichasDoProduto, porId } from '../lib/dados/derivados.js'
import { custearFicha, rotuloCategoria } from '../lib/calc/custos.js'
import { dataHoraFmt, moeda, numero } from '../lib/formato.js'
import { Botao, Campo, Card, Entrada, Etiqueta, Numero, Pagina, Selecao, Vazio } from '../components/ui.jsx'
import DetalheCusto from '../components/DetalheCusto.jsx'

const CATEGORIAS = ['energia', 'mao_de_obra', 'outros'].map((c) => ({ value: c, label: rotuloCategoria(c) }))

export default function FichaTecnica() {
  const { state, executar } = useDados()
  const [produtoId, setProdutoId] = useState(state.produtos[0]?.id || '')
  const [editando, setEditando] = useState(null)
  const [versaoVista, setVersaoVista] = useState(null)
  const custos = custosVigentes(state)
  const materias = porId(state.materias_primas)
  const versoes = produtoId ? fichasDoProduto(state, produtoId) : []
  const atual = versoes[0]
  const exibida = versaoVista ? versoes.find((v) => v.id === versaoVista) : atual

  const custeioExibido = exibida ? custearFicha(exibida, { custos, materias }) : null
  const custeioEdicao = (() => {
    if (!editando) return null
    const itens = editando.itens.filter((l) => l.tipo === 'custo' || l.materiaId).map((l) => ({ ...l, tipo: l.tipo === 'custo' ? 'custo' : materias[l.materiaId]?.tipo === 'papel' ? 'papel' : 'material' }))
    return custearFicha({ unidadesPorPacote: editando.unidadesPorPacote, itens }, { custos, materias })
  })()

  function iniciarEdicao() {
    setVersaoVista(null)
    setEditando(atual ? { unidadesPorPacote: atual.unidadesPorPacote, itens: structuredClone(atual.itens), observacao: '' } : { unidadesPorPacote: 25, itens: [{ tipo: 'material', materiaId: '', pecasPorFolha: '', pecasPorUnidade: 1, quantidadePorPacote: '', desperdicioPct: 0 }], observacao: '' })
  }

  const setLinha = (i, campos) => setEditando({ ...editando, itens: editando.itens.map((l, j) => (j === i ? { ...l, ...campos } : l)) })

  async function salvar() {
    const itens = editando.itens.map((l) => (l.tipo === 'custo' ? l : { ...l, tipo: materias[l.materiaId]?.tipo === 'papel' ? 'papel' : 'material' }))
    await executar((db, st) => salvarFicha(db, st, { produtoId, ...editando, itens }), 'Nova versão da ficha técnica salva.')
    setEditando(null)
  }

  return (
    <Pagina
      titulo="Fichas técnicas"
      descricao="O que entra em cada pacote. Cada alteração gera uma nova versão; produções antigas continuam ligadas à versão que usaram."
      acoes={
        produtoId &&
        !editando && (
          <Botao onClick={iniciarEdicao} disabled={!state.materias_primas.length}>
            {atual ? 'Alterar ficha (nova versão)' : 'Criar ficha'}
          </Botao>
        )
      }
    >
      <Card>
        <Campo rotulo="Produto" className="max-w-md">
          <Selecao
            opcoes={state.produtos.map((p) => ({ value: p.id, label: p.nome }))}
            value={produtoId}
            onChange={(e) => {
              setProdutoId(e.target.value)
              setEditando(null)
              setVersaoVista(null)
            }}
          />
        </Campo>
      </Card>

      {!state.produtos.length && <Vazio>Cadastre um produto primeiro.</Vazio>}

      {editando && (
        <Card titulo={`Editando — será salva como versão ${(atual?.versao || 0) + 1}`}>
          <div className="space-y-4">
            <Campo rotulo="Unidades por pacote" className="max-w-xs">
              <Numero value={editando.unidadesPorPacote} onChange={(v) => setEditando({ ...editando, unidadesPorPacote: v })} />
            </Campo>
            {editando.itens.map((l, i) => {
              const m = materias[l.materiaId]
              return (
                <div key={i} className="grid items-end gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-12">
                  {l.tipo === 'custo' ? (
                    <>
                      <Campo rotulo="Custo adicional" className="sm:col-span-3">
                        <Selecao vazio={null} opcoes={CATEGORIAS} value={l.categoria} onChange={(e) => setLinha(i, { categoria: e.target.value })} />
                      </Campo>
                      <Campo rotulo="Descrição" className="sm:col-span-4">
                        <Entrada value={l.descricao || ''} onChange={(e) => setLinha(i, { descricao: e.target.value })} />
                      </Campo>
                      <Campo rotulo="Valor por pacote (R$)" className="sm:col-span-4">
                        <Numero value={l.valorPorPacote} onChange={(v) => setLinha(i, { valorPorPacote: v })} />
                      </Campo>
                    </>
                  ) : (
                    <>
                      <Campo rotulo="Matéria-prima" className="sm:col-span-4">
                        <Selecao opcoes={state.materias_primas.map((x) => ({ value: x.id, label: x.nome }))} value={l.materiaId} onChange={(e) => setLinha(i, { materiaId: e.target.value, ...(materias[e.target.value]?.unidadeBase === 'disco' ? { pecasPorFolha: 1, pecasPorUnidade: l.pecasPorUnidade || 1 } : {}) })} />
                      </Campo>
                      {m?.unidadeBase === 'disco' ? (
                        <Campo rotulo="Discos por unidade" ajuda="Ex.: 1 tampa por caixa" className="sm:col-span-4">
                          <Numero value={l.pecasPorUnidade} onChange={(v) => setLinha(i, { pecasPorUnidade: v, pecasPorFolha: 1 })} />
                        </Campo>
                      ) : m?.tipo === 'papel' ? (
                        <>
                          <Campo rotulo="Peças por folha" className="sm:col-span-2">
                            <Numero value={l.pecasPorFolha} onChange={(v) => setLinha(i, { pecasPorFolha: v })} />
                          </Campo>
                          <Campo rotulo="Peças por unidade" className="sm:col-span-2">
                            <Numero value={l.pecasPorUnidade} onChange={(v) => setLinha(i, { pecasPorUnidade: v })} />
                          </Campo>
                        </>
                      ) : (
                        <Campo rotulo={`Qtd. por pacote (${m?.unidadeBase || 'un'})`} className="sm:col-span-4">
                          <Numero value={l.quantidadePorPacote} onChange={(v) => setLinha(i, { quantidadePorPacote: v })} />
                        </Campo>
                      )}
                      <Campo rotulo="Desperdício (%)" className="sm:col-span-3">
                        <Numero value={l.desperdicioPct} onChange={(v) => setLinha(i, { desperdicioPct: v })} />
                      </Campo>
                    </>
                  )}
                  <div className="sm:col-span-1">
                    <Botao variante="perigo" className="w-full sm:w-auto" onClick={() => setEditando({ ...editando, itens: editando.itens.filter((_, j) => j !== i) })}>
                      <span className="sm:hidden">Remover</span>
                      <span className="hidden sm:inline" aria-label="Remover">×</span>
                    </Botao>
                  </div>
                </div>
              )
            })}
            <div className="flex flex-wrap gap-2">
              <Botao variante="fantasma" onClick={() => setEditando({ ...editando, itens: [...editando.itens, { tipo: 'material', materiaId: '', pecasPorFolha: '', pecasPorUnidade: 1, quantidadePorPacote: '', desperdicioPct: 0 }] })}>
                + Matéria-prima
              </Botao>
              <Botao variante="fantasma" onClick={() => setEditando({ ...editando, itens: [...editando.itens, { tipo: 'custo', categoria: 'energia', descricao: '', valorPorPacote: '' }] })}>
                + Custo adicional (energia, mão de obra…)
              </Botao>
            </div>
            <Campo rotulo="Motivo da alteração">
              <Entrada value={editando.observacao} onChange={(e) => setEditando({ ...editando, observacao: e.target.value })} />
            </Campo>
            {custeioEdicao && (
              <div className="rounded-lg border border-indigo-100 bg-indigo-50/40 p-4">
                <p className="mb-2 text-xs font-semibold uppercase text-indigo-700">Custo com esta ficha (preço vigente das matérias-primas)</p>
                <DetalheCusto custeio={custeioEdicao} />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Botao variante="secundario" onClick={() => setEditando(null)}>
                Cancelar
              </Botao>
              <Botao onClick={salvar}>Salvar nova versão</Botao>
            </div>
          </div>
        </Card>
      )}

      {!editando && produtoId && (
        <div className="grid gap-6 lg:grid-cols-4">
          <Card titulo={exibida ? `Versão ${exibida.versao} · ${numero(exibida.unidadesPorPacote)} unidades/pacote` : 'Sem ficha técnica'} className="lg:col-span-3">
            {exibida ? (
              <>
                {exibida.id !== atual?.id && <p className="mb-3 rounded bg-slate-100 p-2 text-xs text-slate-600">Versão antiga — mostrada com o custo de hoje das matérias-primas, só para comparação.</p>}
                <DetalheCusto custeio={custeioExibido} />
              </>
            ) : (
              <Vazio>Este produto ainda não tem ficha técnica.</Vazio>
            )}
          </Card>
          <Card titulo="Versões">
            <ul className="space-y-2 text-sm">
              {versoes.map((v) => (
                <li key={v.id}>
                  <button className={`w-full rounded-lg border p-2 text-left ${exibida?.id === v.id ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'}`} onClick={() => setVersaoVista(v.id === atual.id ? null : v.id)}>
                    <span className="font-medium">v{v.versao}</span> {v.id === atual.id && <Etiqueta cor="verde">atual</Etiqueta>}
                    <span className="block text-xs text-slate-500">{dataHoraFmt(v.criadoEm)}</span>
                    {v.observacao && <span className="block text-xs text-slate-600">{v.observacao}</span>}
                    <span className="block text-xs text-slate-500">{state.producoes.filter((p) => p.fichaId === v.id).length} produções</span>
                  </button>
                </li>
              ))}
            </ul>
            {atual && <p className="mt-3 text-xs text-slate-500">Custo atual: {moeda(custeioProduto(state, produtoId, { custos })?.custoPorPacote)}</p>}
          </Card>
        </div>
      )}
    </Pagina>
  )
}
