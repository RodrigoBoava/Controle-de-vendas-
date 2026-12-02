import { useState } from 'react'
import { TIPOS_MATERIA, tipoInfo } from '../lib/tipos.js'
import { useDados } from '../lib/dados/contexto.jsx'
import { salvarMateria } from '../lib/dados/servicos.js'
import { comprasSuspeitas, custosVigentes, saldoMaterias } from '../lib/dados/derivados.js'
import { pesoFolhaKg, folhasPorKg, folhasPorTonelada, gramaturaEquivalente, papelValido, unidadesPorToneladaInformadas, areaFolhaM2 } from '../lib/calc/papel.js'
import { moeda, numero, dataFmt, unidadeFmt } from '../lib/formato.js'
import AcoesCadastro from '../components/AcoesCadastro.jsx'
import { Alternar, Botao, Campo, Card, Entrada, Etiqueta, Modal, Numero, Pagina, Selecao, Tabela } from '../components/ui.jsx'

const NOVO = { nome: '', tipo: 'papel', unidadeBase: 'disco', larguraCm: '', alturaCm: '', diametroCm: '', espessuraMm: '', modoPeso: 'pacotes', pacotesPorTonelada: '', unidadesPorPacote: '', folhasPorTonelada: '', gramatura: '', estoqueMinimo: '', ativo: true }

const abrir = (m) => ({
  ...m,
  modoPeso: m.pacotesPorTonelada && m.unidadesPorPacote ? 'pacotes' : m.gramatura && !m.folhasPorTonelada ? 'gramatura' : 'fpt',
  larguraCm: m.larguraCm ?? '',
  alturaCm: m.alturaCm ?? '',
  diametroCm: m.diametroCm ?? '',
  espessuraMm: m.espessuraMm ?? '',
  pacotesPorTonelada: m.pacotesPorTonelada ?? '',
  unidadesPorPacote: m.unidadesPorPacote ?? '',
  folhasPorTonelada: m.folhasPorTonelada ?? '',
  gramatura: m.gramatura ?? '',
})

/** Dados do formulário conforme a forma escolhida para informar o peso. */
function dadosPapel(form) {
  return {
    ...form,
    pacotesPorTonelada: form.modoPeso === 'pacotes' ? form.pacotesPorTonelada : '',
    unidadesPorPacote: form.unidadesPorPacote,
    folhasPorTonelada: form.modoPeso === 'fpt' ? form.folhasPorTonelada : form.modoPeso === 'pacotes' ? unidadesPorToneladaInformadas(form) : '',
    gramatura: form.modoPeso === 'gramatura' ? form.gramatura : '',
  }
}

const nomeUn = (m) => (m.unidadeBase === 'disco' ? 'disco' : m.unidadeBase === 'folha' ? 'folha' : m.unidadeBase)
const TIPOS = TIPOS_MATERIA.map(({ value, label }) => ({ value, label }))
const UNIDADES = [
  { value: 'un', label: 'Unidade (un)' },
  { value: 'kg', label: 'Quilo (kg)' },
  { value: 'm', label: 'Metro (m)' },
  { value: 'l', label: 'Litro (L)' },
]

export default function Materias() {
  const { state, executar } = useDados()
  const [form, setForm] = useState(null)
  const [verArquivados, setVerArquivados] = useState(false)
  const custos = custosVigentes(state)
  const saldos = saldoMaterias(state)
  const usada = (id) => state.compra_itens.some((i) => i.materiaId === id)
  const [busca, setBusca] = useState('')
  const [filtroTipo, setFiltroTipo] = useState('')

  const visiveis = [...state.materias_primas].filter((x) => !x.excluidoEm && (verArquivados || x.ativo !== false))
  const tiposEmUso = TIPOS_MATERIA.filter((t) => visiveis.some((m) => m.tipo === t.value))
  const termo = busca.trim().toLowerCase()
  const linhas = visiveis
    .filter((m) => (!filtroTipo || m.tipo === filtroTipo) && (!termo || m.nome.toLowerCase().includes(termo)))
    .sort((a, b) => a.nome.localeCompare(b.nome))

  const suspeitas = new Set(comprasSuspeitas(state, custos).map((x) => x.materia.id))
  const compraSuspeita = (m) => suspeitas.has(m.id)

  async function salvar() {
    const dados = form.tipo === 'papel' ? dadosPapel(form) : form
    await executar((db, st) => salvarMateria(db, st, dados), 'Matéria-prima salva.')
    setForm(null)
  }

  const travado = form?.id && usada(form.id)

  return (
    <Pagina titulo="Matérias-primas" descricao="Papel, plástico e demais insumos. O custo vigente vem sempre da compra mais recente (frete e despesas já rateados)." acoes={<Botao onClick={() => setForm(NOVO)}>+ Nova matéria-prima</Botao>}>
      <Card acoes={<Alternar rotulo="Mostrar matérias-primas arquivadas" marcado={verArquivados} aoMudar={setVerArquivados} />}>
        {visiveis.length > 0 && (
          <div className="mb-4 space-y-3">
            <Entrada type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome…" aria-label="Buscar matéria-prima" />
            {tiposEmUso.length > 1 && (
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {[{ value: '', curto: 'Todos' }, ...tiposEmUso].map((t) => {
                  const n = t.value ? visiveis.filter((m) => m.tipo === t.value).length : visiveis.length
                  const ativo = filtroTipo === t.value
                  return (
                    <button
                      key={t.value || 'todos'}
                      type="button"
                      onClick={() => setFiltroTipo(t.value)}
                      className={`min-h-11 shrink-0 rounded-full border px-3.5 py-1.5 sm:min-h-0 text-sm font-medium ${ativo ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}
                    >
                      {t.curto} <span className={ativo ? 'text-indigo-200' : 'text-slate-400'}>{n}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}
        <Tabela
          linhas={linhas}
          aoClicar={(m) => setForm(abrir(m))}
          vazio={visiveis.length ? 'Nenhuma matéria-prima com esse filtro.' : 'Nenhuma matéria-prima cadastrada. Comece pelo papel.'}
          colunas={[
            { titulo: 'Nome', valor: (m) => m.nome },
            { titulo: 'Tipo', valor: (m) => <Etiqueta cor={tipoInfo(m.tipo).cor}>{tipoInfo(m.tipo).curto}</Etiqueta> },
            {
              titulo: 'Especificação',
              valor: (m) =>
                m.tipo === 'papel' ? (
                  <span>
                    {m.unidadeBase === 'disco' ? `Disco${m.diametroCm ? ` Ø ${numero(m.diametroCm)} cm` : ''}` : `Folha ${numero(m.larguraCm)}×${numero(m.alturaCm)} cm`}
                    {m.espessuraMm ? ` · ${numero(m.espessuraMm, 2)} mm` : ''}
                    <span className="block text-xs text-slate-500">
                      {m.pacotesPorTonelada && m.unidadesPorPacote ? `${numero(m.pacotesPorTonelada)} pct × ${numero(m.unidadesPorPacote)} = ` : ''}
                      {numero(folhasPorTonelada(m), 0)} {nomeUn(m)}s/t · {numero(pesoFolhaKg(m) * 1000, 1)} g/{nomeUn(m)}
                    </span>
                  </span>
                ) : m.unidadesPorPacote > 0 ? (
                  <span>
                    Pacote com {numero(m.unidadesPorPacote)} {unidadeFmt(m.unidadeBase)}
                  </span>
                ) : (
                  unidadeFmt(m.unidadeBase)
                ),
            },
            {
              titulo: 'Estoque',
              direita: true,
              valor: (m) => {
                const s = saldos[m.id] || 0
                const baixo = m.estoqueMinimo && s < m.estoqueMinimo
                return (
                  <span className={baixo ? 'font-semibold text-red-600' : ''}>
                    {numero(s, 2)} {unidadeFmt(m.unidadeBase)}
                    {m.tipo === 'papel' && <span className="block text-xs text-slate-400">{numero(s * pesoFolhaKg(m), 1)} kg</span>}
                    {m.tipo !== 'papel' && m.unidadesPorPacote > 1 && s > 0 && <span className="block text-xs text-slate-400">≈ {numero(s / m.unidadesPorPacote, 1)} pacotes</span>}
                  </span>
                )
              },
            },
            {
              titulo: 'Custo vigente',
              direita: true,
              valor: (m) =>
                custos[m.id] ? (
                  <span>
                    <strong>{moeda(custos[m.id].custoUnitarioBase, 4)}</strong> / {nomeUn(m)}
                    {m.unidadesPorPacote > 0 && <span className="block text-xs text-slate-500">{moeda(custos[m.id].custoUnitarioBase * m.unidadesPorPacote, 2)} / pacote do fornecedor</span>}
                    {compraSuspeita(m) && (
                      <span className="mt-1 block" title="A última compra entrou em unidades soltas e menos de 1 pacote. Se eram pacotes, edite a compra em Compras e notas e escolha a unidade &quot;pacotes&quot;.">
                        <Etiqueta cor="vermelho">confira a compra: unidade?</Etiqueta>
                      </span>
                    )}
                  </span>
                ) : (
                  <Etiqueta cor="amarelo">sem compra</Etiqueta>
                ),
            },
            { titulo: 'Custo/kg · /t', direita: true, valor: (m) => (custos[m.id]?.custoPorKg ? <span>{moeda(custos[m.id].custoPorKg, 4)}<span className="block text-xs text-slate-500">{moeda(custos[m.id].custoPorKg * 1000, 2)}/t</span></span> : '—') },
            { titulo: 'Desde', valor: (m) => (custos[m.id] ? `${dataFmt(custos[m.id].origem.data)} · ${custos[m.id].origem.fornecedorNome}` : '—') },
            { titulo: '', valor: (m) => <>{m.ativo === false && <Etiqueta>Arquivado</Etiqueta>} <AcoesCadastro tabela="materias_primas" item={m} aoEditar={(x) => setForm(abrir(x))} /></> },
          ]}
        />
      </Card>

      <Modal titulo={form?.id ? 'Editar matéria-prima' : 'Nova matéria-prima'} aberto={!!form} aoFechar={() => setForm(null)}>
        {form && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo rotulo="Nome *" className="sm:col-span-2">
              <Entrada value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Papel Paraná 110" autoFocus />
            </Campo>
            <Campo rotulo="Tipo">
              <Selecao
                vazio={null}
                opcoes={travado ? TIPOS.filter((t) => t.value !== 'papel') : TIPOS}
                value={form.tipo}
                disabled={travado && form.tipo === 'papel'}
                onChange={(e) => {
                  const t = e.target.value
                  // Já com compras: só muda a classificação; a unidade fica como está.
                  if (travado) setForm({ ...form, tipo: t })
                  else setForm({ ...form, tipo: t, unidadeBase: t === 'papel' ? 'disco' : form.tipo === 'papel' ? 'un' : form.unidadeBase })
                }}
              />
            </Campo>
            {form.tipo !== 'papel' ? (
              <Campo rotulo="Unidade de controle">
                <Selecao vazio={null} opcoes={UNIDADES} value={form.unidadeBase} disabled={travado} onChange={(e) => setForm({ ...form, unidadeBase: e.target.value })} />
              </Campo>
            ) : (
              <div />
            )}
            {form.tipo !== 'papel' && (
              <Campo rotulo={`${unidadeFmt(form.unidadeBase)} por pacote do fornecedor`} ajuda="Opcional. Ex.: envelope — 1 pacote = 500 un" className="sm:col-span-2">
                <Numero value={form.unidadesPorPacote} disabled={travado} onChange={(v) => setForm({ ...form, unidadesPorPacote: v })} placeholder="Ex.: 500" />
              </Campo>
            )}
            {form.tipo === 'papel' && (
              <>
                <Campo rotulo="Formato">
                  <Selecao
                    vazio={null}
                    disabled={travado}
                    opcoes={[
                      { value: 'disco', label: 'Disco (já cortado)' },
                      { value: 'folha', label: 'Folha retangular' },
                    ]}
                    value={form.unidadeBase}
                    onChange={(e) => setForm({ ...form, unidadeBase: e.target.value })}
                  />
                </Campo>
                <Campo rotulo="Espessura (mm)" ajuda="Opcional">
                  <Numero value={form.espessuraMm} disabled={travado} onChange={(v) => setForm({ ...form, espessuraMm: v })} />
                </Campo>
                {form.unidadeBase === 'disco' ? (
                  <Campo rotulo="Diâmetro do disco (cm)" ajuda="Opcional">
                    <Numero value={form.diametroCm} disabled={travado} onChange={(v) => setForm({ ...form, diametroCm: v })} />
                  </Campo>
                ) : (
                  <>
                    <Campo rotulo="Largura da folha (cm)">
                      <Numero value={form.larguraCm} disabled={travado} onChange={(v) => setForm({ ...form, larguraCm: v })} />
                    </Campo>
                    <Campo rotulo="Altura da folha (cm)">
                      <Numero value={form.alturaCm} disabled={travado} onChange={(v) => setForm({ ...form, alturaCm: v })} />
                    </Campo>
                  </>
                )}
                <Campo rotulo="Como vem do fornecedor" className="sm:col-span-2">
                  <Selecao
                    vazio={null}
                    disabled={travado}
                    opcoes={[
                      { value: 'pacotes', label: 'Pacotes por tonelada × unidades por pacote' },
                      { value: 'fpt', label: `Total de ${form.unidadeBase === 'disco' ? 'discos' : 'folhas'} por tonelada` },
                      { value: 'gramatura', label: 'Gramatura (g/m²)' },
                    ]}
                    value={form.modoPeso}
                    onChange={(e) => setForm({ ...form, modoPeso: e.target.value })}
                  />
                </Campo>
                {form.modoPeso === 'pacotes' && (
                  <>
                    <Campo rotulo="Pacotes por tonelada">
                      <Numero value={form.pacotesPorTonelada} disabled={travado} onChange={(v) => setForm({ ...form, pacotesPorTonelada: v })} placeholder="Ex.: 100" />
                    </Campo>
                    <Campo rotulo={`${form.unidadeBase === 'disco' ? 'Discos' : 'Folhas'} por pacote`}>
                      <Numero value={form.unidadesPorPacote} disabled={travado} onChange={(v) => setForm({ ...form, unidadesPorPacote: v })} placeholder="Ex.: 121" />
                    </Campo>
                  </>
                )}
                {form.modoPeso === 'fpt' && (
                  <Campo rotulo={`${form.unidadeBase === 'disco' ? 'Discos' : 'Folhas'} por tonelada`} className="sm:col-span-2">
                    <Numero value={form.folhasPorTonelada} disabled={travado} onChange={(v) => setForm({ ...form, folhasPorTonelada: v })} />
                  </Campo>
                )}
                {form.modoPeso === 'gramatura' && (
                  <Campo rotulo="Gramatura (g/m²)" className="sm:col-span-2">
                    <Numero value={form.gramatura} disabled={travado} onChange={(v) => setForm({ ...form, gramatura: v })} />
                  </Campo>
                )}
                {(() => {
                  const papel = dadosPapel(form)
                  const un = form.unidadeBase === 'disco' ? 'disco' : 'folha'
                  return (
                    <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600 sm:col-span-2">
                      {papelValido(papel) ? (
                        <>
                          <strong>{numero(folhasPorTonelada(papel), 0)} {un}s por tonelada</strong> · {numero(pesoFolhaKg(papel) * 1000, 2)} g por {un} · {numero(folhasPorKg(papel), 3)} {un}s/kg
                          {areaFolhaM2(papel) > 0 && <> · ≈ {numero(gramaturaEquivalente(papel), 0)} g/m²</>}
                        </>
                      ) : (
                        'Informe como o papel vem do fornecedor'
                      )}
                    </div>
                  )
                })()}
              </>
            )}
            <Campo rotulo={`Estoque mínimo (${form.tipo === 'papel' ? (form.unidadeBase === 'disco' ? 'discos' : 'folhas') : unidadeFmt(form.unidadeBase)})`}>
              <Numero value={form.estoqueMinimo} onChange={(v) => setForm({ ...form, estoqueMinimo: v })} />
            </Campo>
            {form.id && (
              <label className="flex items-center gap-2 self-end text-sm">
                <input type="checkbox" checked={form.ativo !== false} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} /> Ativa
              </label>
            )}
            {travado && <p className="text-xs text-amber-700 sm:col-span-2">Esta matéria-prima já tem compras: unidade, medidas, espessura, quantidade por pacote e folhas por tonelada ficam travadas para não alterar custos antigos. O tipo ainda pode ser trocado (menos de/para papel). Se o material mudou, cadastre um novo.</p>}
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Botao variante="secundario" onClick={() => setForm(null)}>
                Cancelar
              </Botao>
              <Botao onClick={salvar}>Salvar</Botao>
            </div>
          </div>
        )}
      </Modal>
    </Pagina>
  )
}
