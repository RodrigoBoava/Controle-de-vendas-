import { useState } from 'react'
import { useDados } from '../lib/dados/contexto.jsx'
import { salvarFicha } from '../lib/dados/servicos.js'
import { custosVigentes, custeioProduto, fichasDoProduto, porId } from '../lib/dados/derivados.js'
import { custearFicha, rotuloCategoria } from '../lib/calc/custos.js'
import { dataHoraFmt, moeda, numero } from '../lib/formato.js'
import { Botao, Campo, Card, Entrada, Etiqueta, Numero, Pagina, Selecao, Vazio } from '../components/ui.jsx'
import { TIPOS_MATERIA, tipoInfo } from '../lib/tipos.js'
import DetalheCusto from '../components/DetalheCusto.jsx'

const CATEGORIAS = ['energia', 'mao_de_obra', 'outros'].map((c) => ({ value: c, label: rotuloCategoria(c) }))

const ativa = (x) => !x.excluidoEm && x.ativo !== false
const ordemTipo = Object.fromEntries(TIPOS_MATERIA.map((t, i) => [t.value, i]))

/** Nome + tipo + medida, para distinguir itens com nomes parecidos (ex.: dois "Papel Paraná 120"). */
function rotuloMateria(m) {
  const extra =
    m.tipo === 'papel'
      ? m.unidadeBase === 'disco'
        ? m.diametroCm
          ? `disco Ø ${numero(m.diametroCm)} cm`
          : 'disco'
        : m.larguraCm
          ? `folha ${numero(m.larguraCm)}×${numero(m.alturaCm)}`
          : 'folha'
      : m.unidadesPorPacote > 0
        ? `pct ${numero(m.unidadesPorPacote)} ${m.unidadeBase}`
        : m.unidadeBase
  return `${m.nome} · ${tipoInfo(m.tipo).curto} · ${extra}${m.ativo === false || m.excluidoEm ? ' (arquivada)' : ''}`
}

const linhaMaterial = (materiaId = '', materia) => ({
  tipo: 'material',
  materiaId,
  pecasPorFolha: materia?.unidadeBase === 'disco' ? 1 : '',
  pecasPorUnidade: 1,
  quantidadePorPacote: '',
  desperdicioPct: 0,
})

export default function FichaTecnica() {
  const { state, executar } = useDados()
  const [produtoId, setProdutoId] = useState(() => state.produtos.find((p) => !p.excluidoEm && p.ativo !== false)?.id || '')
  const [editando, setEditando] = useState(null)
  const [versaoVista, setVersaoVista] = useState(null)
  const custos = custosVigentes(state)
  const materias = porId(state.materias_primas)
  const materiasAtivas = state.materias_primas.filter(ativa).sort((a, b) => (ordemTipo[a.tipo] ?? 99) - (ordemTipo[b.tipo] ?? 99) || a.nome.localeCompare(b.nome))
  const produtosAtivos = state.produtos.filter((p) => ativa(p) || p.id === produtoId).sort((a, b) => a.nome.localeCompare(b.nome))
  const usadasNaFicha = new Set((editando?.itens || []).filter((l) => l.tipo !== 'custo' && l.materiaId).map((l) => l.materiaId))
  const naoUsadas = materiasAtivas.filter((m) => !usadasNaFicha.has(m.id))
  /** Opções de uma linha: ativas que ainda não estão em outra linha (+ a própria, mesmo se arquivada). */
  const opcoesLinha = (atualId) => [
    ...(atualId && materias[atualId] && !ativa(materias[atualId]) ? [materias[atualId]] : []),
    ...materiasAtivas.filter((m) => m.id === atualId || !usadasNaFicha.has(m.id)),
  ].map((m) => ({ value: m.id, label: rotuloMateria(m) }))
  const adicionarMateria = (m) => {
    // Reaproveita uma linha vazia, se houver; senão cria uma nova.
    const vazia = editando.itens.findIndex((l) => l.tipo !== 'custo' && !l.materiaId)
    const nova = linhaMaterial(m?.id || '', m)
    setEditando({ ...editando, itens: vazia >= 0 && m ? editando.itens.map((l, j) => (j === vazia ? nova : l)) : [...editando.itens, nova] })
  }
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
    setEditando(atual ? { unidadesPorPacote: atual.unidadesPorPacote, itens: structuredClone(atual.itens), observacao: '' } : { unidadesPorPacote: 25, itens: [linhaMaterial()], observacao: '' })
  }

  const setLinha = (i, campos) => setEditando({ ...editando, itens: editando.itens.map((l, j) => (j === i ? { ...l, ...campos } : l)) })

  async function salvar() {
    const itens = editando.itens.map((linha) => {
      const l = { ...linha }
      delete l._novo // marca só da tela (foca o campo de valor da linha nova)
      return l.tipo === 'custo' ? l : { ...l, tipo: materias[l.materiaId]?.tipo === 'papel' ? 'papel' : 'material' }
    })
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
            opcoes={produtosAtivos.map((p) => ({ value: p.id, label: p.nome }))}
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
                <div key={i} className="grid grid-cols-1 items-end gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-12">
                  <p className="text-xs font-semibold uppercase text-slate-500 sm:col-span-12">
                    {l.tipo === 'custo' ? 'Custo adicional' : `Matéria-prima ${editando.itens.slice(0, i + 1).filter((x) => x.tipo !== 'custo').length}`}
                    {m && <span className="ml-2 font-normal normal-case text-slate-400">{tipoInfo(m.tipo).curto}</span>}
                  </p>
                  {l.tipo === 'custo' ? (
                    <>
                      <Campo rotulo="Tipo de custo" className="sm:col-span-3">
                        <Selecao vazio={null} opcoes={CATEGORIAS} value={l.categoria} onChange={(e) => setLinha(i, { categoria: e.target.value })} />
                      </Campo>
                      <Campo rotulo="Descrição (opcional)" className="sm:col-span-4">
                        <Entrada value={l.descricao || ''} onChange={(e) => setLinha(i, { descricao: e.target.value })} placeholder="Ex.: luz da máquina, ajudante" />
                      </Campo>
                      <Campo rotulo="Quanto custa por pacote *" className="sm:col-span-4" ajuda={Number(l.valorPorPacote) > 0 ? `Soma ${moeda(Number(l.valorPorPacote), 2)} ao custo de cada pacote` : 'Digite o valor em reais. Ex.: 0,50'}>
                        <div className="relative">
                          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-slate-500">R$</span>
                          <Numero
                            className={`pl-10 font-semibold ${Number(l.valorPorPacote) > 0 ? '' : 'border-amber-400 bg-amber-50'}`}
                            value={l.valorPorPacote}
                            onChange={(v) => setLinha(i, { valorPorPacote: v })}
                            placeholder="0,00"
                            autoFocus={!!l._novo}
                            aria-label="Valor do custo adicional por pacote, em reais"
                          />
                        </div>
                      </Campo>
                    </>
                  ) : (
                    <>
                      <Campo rotulo="Matéria-prima" className="sm:col-span-4">
                        <Selecao opcoes={opcoesLinha(l.materiaId)} value={l.materiaId} onChange={(e) => setLinha(i, { materiaId: e.target.value, ...(materias[e.target.value]?.unidadeBase === 'disco' ? { pecasPorFolha: 1, pecasPorUnidade: l.pecasPorUnidade || 1 } : {}) })} />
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
                        <Campo
                          rotulo={`Quantos ${m?.unidadeBase || 'un'} vão em 1 pacote do produto`}
                          className="sm:col-span-4"
                          ajuda={
                            Number(m?.unidadesPorPacote) > 0
                              ? `Conte unidades soltas, não pacotes do fornecedor. Ex.: 1 pacote do fornecedor = ${numero(m.unidadesPorPacote)} ${m.unidadeBase || 'un'}.`
                              : 'Conte unidades soltas, não pacotes do fornecedor.'
                          }
                        >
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
            {naoUsadas.length > 0 && (
              <div className="rounded-lg border border-dashed border-indigo-200 bg-indigo-50/40 p-3">
                <p className="mb-2 text-xs font-semibold uppercase text-indigo-700">Adicionar matéria-prima à ficha (toque em cada uma que o produto usa)</p>
                <div className="flex flex-wrap gap-2">
                  {naoUsadas.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => adicionarMateria(m)}
                      className="min-h-10 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:border-indigo-400 hover:bg-indigo-50 active:bg-indigo-100"
                    >
                      + {m.nome} <span className="text-xs text-slate-400">{tipoInfo(m.tipo).curto}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Botao variante="fantasma" onClick={() => setEditando({ ...editando, itens: [...editando.itens, { tipo: 'custo', categoria: 'energia', descricao: '', valorPorPacote: '', _novo: true }] })}>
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
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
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
