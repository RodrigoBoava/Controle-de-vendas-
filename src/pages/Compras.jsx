import { useState } from 'react'
import { useDados } from '../lib/dados/contexto.jsx'
import { registrarCompra, estornarCompra, corrigirCompra } from '../lib/dados/servicos.js'
import { porId, situacao } from '../lib/dados/derivados.js'
import { calcularCompra } from '../lib/calc/compras.js'
import { moeda, numero, dataFmt, hojeISO, unidadeFmt } from '../lib/formato.js'
import Confirmar from '../components/Confirmar.jsx'
import { Acoes, Alternar, Botao, BotaoAcao, Campo, Card, Entrada, Etiqueta, Modal, Numero, Pagina, Selecao, Tabela } from '../components/ui.jsx'

const itemVazio = () => ({ materiaId: '', quantidade: '', unidade: 't', fator: 1, precoUnitario: '', freteValor: '', freteForma: 't', ipiValor: '', ipiForma: '%' })

const nomeUn = (m) => (m?.unidadeBase === 'disco' ? 'disco' : m?.tipo === 'papel' ? 'folha' : unidadeFmt(m?.unidadeBase || 'un'))
const rotUnidade = (u, m) => ({ kg: 'kg', t: 'tonelada', pacote: 'pacote', folha: nomeUn(m) })[u] || u
const FORMAS_FRETE = [
  { value: 't', label: 'R$ por tonelada' },
  { value: 'kg', label: 'R$ por kg' },
  { value: 'total', label: 'R$ total do item' },
]
const FORMAS_IPI = [
  { value: '%', label: '% sobre o valor' },
  { value: 't', label: 'R$ por tonelada' },
  { value: 'kg', label: 'R$ por kg' },
  { value: 'total', label: 'R$ total do item' },
]
const temPeso = (m) => m?.tipo === 'papel' || m?.unidadeBase === 'kg'

export default function Compras() {
  const { state, executar } = useDados()
  const [nova, setNova] = useState(null)
  const [detalhe, setDetalhe] = useState(null)
  const [excluir, setExcluir] = useState(null)
  const [verExcluidas, setVerExcluidas] = useState(false)
  const forn = porId(state.fornecedores)

  const linhas = [...state.compras]
    .sort((a, b) => `${b.data}${b.criadoEm}`.localeCompare(`${a.data}${a.criadoEm}`))
    .map((c) => ({ ...c, situacao: situacao(state, 'compras', c.id) }))
    .filter((c) => verExcluidas || c.situacao === 'ativa')

  function corrigir(c) {
    const itens = state.compra_itens
      .filter((i) => i.compraId === c.id)
      .map((i) => ({ materiaId: i.materiaId, quantidade: i.quantidade, unidade: i.unidade, fator: i.fator, precoUnitario: i.precoUnitario, freteValor: i.freteValor || '', freteForma: i.freteForma || 't', ipiValor: i.ipiValor || '', ipiForma: i.ipiForma || '%' }))
    setNova({ ...c, itens, corrigindo: c.id, motivoCorrecao: '' })
  }

  return (
    <Pagina
      titulo="Compras e notas fiscais"
      descricao="Cada compra atualiza o estoque e o custo vigente da matéria-prima. Frete, despesas e descontos são rateados entre os itens. Ao editar ou excluir, a versão anterior fica guardada no histórico com o motivo."
      acoes={
        <Botao onClick={() => setNova({ fornecedorId: '', data: hojeISO(), numeroNf: '', frete: '', outrasDespesas: '', desconto: '', metodoRateio: 'valor', observacao: '', itens: [itemVazio()] })} disabled={!state.fornecedores.length || !state.materias_primas.length}>
          + Registrar compra
        </Botao>
      }
    >
      {(!state.fornecedores.length || !state.materias_primas.length) && <p className="text-sm text-amber-700">Cadastre pelo menos um fornecedor e uma matéria-prima antes de registrar compras.</p>}
      <Card acoes={<Alternar rotulo="Mostrar excluídas e corrigidas" marcado={verExcluidas} aoMudar={setVerExcluidas} />}>
        <Tabela
          linhas={linhas.map((c) => ({ ...c, _apagado: c.situacao !== 'ativa' }))}
          aoClicar={setDetalhe}
          vazio="Nenhuma compra registrada."
          colunas={[
            { titulo: 'Data', valor: (c) => dataFmt(c.data) },
            { titulo: 'NF', valor: (c) => c.numeroNf || 's/n' },
            { titulo: 'Fornecedor', valor: (c) => forn[c.fornecedorId]?.nome },
            { titulo: 'Itens', valor: (c) => state.compra_itens.filter((i) => i.compraId === c.id).length },
            { titulo: 'Mercadoria', direita: true, valor: (c) => moeda(c.valorMercadoria) },
            { titulo: 'Frete + desp.', direita: true, valor: (c) => moeda(c.frete + c.outrasDespesas - c.desconto) },
            { titulo: 'Total', direita: true, valor: (c) => <strong>{moeda(c.valorTotal)}</strong> },
            {
              titulo: '',
              valor: (c) =>
                c.situacao === 'ativa' ? (
                  <Acoes>
                    <BotaoAcao onClick={() => corrigir(c)}>Editar</BotaoAcao>
                    <BotaoAcao cor="perigo" onClick={() => setExcluir(c)}>
                      Excluir
                    </BotaoAcao>
                  </Acoes>
                ) : (
                  <Etiqueta cor={c.situacao === 'corrigida' ? 'amarelo' : 'vermelho'}>{c.situacao === 'corrigida' ? 'Corrigida' : 'Excluída'}</Etiqueta>
                ),
            },
          ]}
        />
      </Card>
      {nova && <NovaCompra inicial={nova} aoFechar={() => setNova(null)} executar={executar} state={state} />}
      <Confirmar
        aberto={!!excluir}
        titulo={`Excluir a compra NF ${excluir?.numeroNf || 's/n'}?`}
        mensagem="O estoque desta compra será retirado e o custo da matéria-prima volta para a compra anterior. A compra sai da lista, mas fica guardada no histórico com o motivo (regra de rastreabilidade)."
        rotuloBotao="Excluir compra"
        pedirMotivo
        aoConfirmar={(motivo) => executar((db, st) => estornarCompra(db, st, excluir.id, motivo), 'Compra excluída. Estoque e custos recalculados.')}
        aoFechar={() => setExcluir(null)}
      />
      {detalhe && <DetalheCompra compra={detalhe} aoFechar={() => setDetalhe(null)} executar={executar} state={state} />}
    </Pagina>
  )
}

function NovaCompra({ inicial, aoFechar, executar, state }) {
  const [c, setC] = useState(inicial)
  const materias = porId(state.materias_primas)
  const setItem = (i, campos) => setC({ ...c, itens: c.itens.map((it, j) => (j === i ? { ...it, ...campos } : it)) })

  const previa = (() => {
    const validos = c.itens.map((i, idx) => ({ ...i, _idx: idx })).filter((i) => i.materiaId && Number(i.quantidade) > 0)
    if (!validos.length) return null
    try {
      return calcularCompra({ ...c, itens: validos }, materias)
    } catch {
      return null
    }
  })()

  async function salvar() {
    if (c.corrigindo) await executar((db, st) => corrigirCompra(db, st, c.corrigindo, c, c.motivoCorrecao), 'Compra corrigida. Estoque e custos recalculados.')
    else await executar((db, st) => registrarCompra(db, st, c), 'Compra registrada. Estoque e custos atualizados.')
    aoFechar()
  }

  const ativos = state.materias_primas.filter((m) => m.ativo !== false || c.itens.some((i) => i.materiaId === m.id))
  return (
    <Modal titulo={c.corrigindo ? `Editar compra NF ${inicial.numeroNf || 's/n'}` : 'Registrar compra'} aberto aoFechar={aoFechar} largo>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-4">
          <Campo rotulo="Fornecedor *" className="sm:col-span-2">
            <Selecao opcoes={state.fornecedores.filter((f) => f.ativo !== false || f.id === c.fornecedorId).map((f) => ({ value: f.id, label: f.nome }))} value={c.fornecedorId} onChange={(e) => setC({ ...c, fornecedorId: e.target.value })} />
          </Campo>
          <Campo rotulo="Data *">
            <Entrada type="date" value={c.data} onChange={(e) => setC({ ...c, data: e.target.value })} />
          </Campo>
          <Campo rotulo="Nº da nota fiscal">
            <Entrada value={c.numeroNf} onChange={(e) => setC({ ...c, numeroNf: e.target.value })} />
          </Campo>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase text-slate-500">Itens da nota</p>
          {c.itens.map((it, i) => {
            const m = materias[it.materiaId]
            const calc = previa?.itens.find((x) => x._idx === i)
            const formasFrete = temPeso(m) ? FORMAS_FRETE : FORMAS_FRETE.filter((f) => f.value === 'total')
            const formasIpi = temPeso(m) ? FORMAS_IPI : FORMAS_IPI.filter((f) => f.value === '%' || f.value === 'total')
            return (
              <div key={i} className="space-y-2 rounded-lg bg-slate-50 p-3">
                <div className="grid items-end gap-2 sm:grid-cols-12">
                  <Campo rotulo="Matéria-prima" className="sm:col-span-4">
                    <Selecao
                      opcoes={ativos.map((x) => ({ value: x.id, label: x.nome }))}
                      value={it.materiaId}
                      onChange={(e) => {
                        const nm = materias[e.target.value]
                        const papel = nm?.tipo === 'papel'
                        setItem(i, { materiaId: e.target.value, unidade: papel ? 't' : nm?.unidadeBase, freteForma: temPeso(nm) ? 't' : 'total', ipiForma: papel ? 't' : '%' })
                      }}
                    />
                  </Campo>
                  <Campo rotulo="Quantidade" className="sm:col-span-2">
                    <Numero value={it.quantidade} onChange={(v) => setItem(i, { quantidade: v })} />
                  </Campo>
                  <Campo rotulo="Unidade" className="sm:col-span-2">
                    {m?.tipo === 'papel' ? (
                      <Selecao
                        vazio={null}
                        opcoes={[
                          { value: 't', label: 'toneladas' },
                          { value: 'kg', label: 'kg' },
                          ...(m.unidadesPorPacote > 0 ? [{ value: 'pacote', label: `pacotes (${m.unidadesPorPacote} ${nomeUn(m)}s)` }] : []),
                          { value: 'folha', label: `${nomeUn(m)}s` },
                        ]}
                        value={it.unidade}
                        onChange={(e) => setItem(i, { unidade: e.target.value })}
                      />
                    ) : (
                      <div className="flex items-center gap-1 text-sm">
                        <span className="text-slate-500">×</span>
                        <Numero value={it.fator} onChange={(v) => setItem(i, { fator: v })} title="Quantos itens da unidade-base vêm em cada unidade comprada (ex.: pacote com 100 = 100)" />
                        <span className="text-slate-500">{unidadeFmt(m?.unidadeBase || 'un')}</span>
                      </div>
                    )}
                  </Campo>
                  <Campo rotulo={`Preço por ${m?.tipo === 'papel' ? rotUnidade(it.unidade, m) : 'unid. comprada'} (R$)`} className="sm:col-span-3">
                    <Numero value={it.precoUnitario} onChange={(v) => setItem(i, { precoUnitario: v })} />
                  </Campo>
                  <div className="sm:col-span-1">
                    {c.itens.length > 1 && (
                      <Botao variante="perigo" onClick={() => setC({ ...c, itens: c.itens.filter((_, j) => j !== i) })}>
                        ×
                      </Botao>
                    )}
                  </div>
                </div>
                <div className="grid items-end gap-2 sm:grid-cols-12">
                  <Campo rotulo="Frete do item" className="sm:col-span-2">
                    <Numero value={it.freteValor} onChange={(v) => setItem(i, { freteValor: v })} placeholder="0" />
                  </Campo>
                  <Campo rotulo="Frete cobrado em" className="sm:col-span-2">
                    <Selecao vazio={null} opcoes={formasFrete} value={it.freteForma} onChange={(e) => setItem(i, { freteForma: e.target.value })} />
                  </Campo>
                  <Campo rotulo="IPI" className="sm:col-span-2">
                    <Numero value={it.ipiValor} onChange={(v) => setItem(i, { ipiValor: v })} placeholder="0" />
                  </Campo>
                  <Campo rotulo="IPI cobrado em" className="sm:col-span-2">
                    <Selecao vazio={null} opcoes={formasIpi} value={it.ipiForma} onChange={(e) => setItem(i, { ipiForma: e.target.value })} />
                  </Campo>
                  {calc && (
                    <div className="rounded-md bg-white px-3 py-2 text-xs text-slate-600 sm:col-span-4">
                      <span className="font-semibold text-slate-900">Custo final: {moeda(calc.custoTotal, 2)}</span>
                      {calc.pesoKg > 0 && (
                        <span className="block">
                          {moeda(calc.custoPorKg, 4)}/kg · {moeda(calc.custoPorTonelada, 2)}/t
                        </span>
                      )}
                      <span className="block font-semibold text-indigo-700">
                        {moeda(calc.custoUnitarioBase, 4)} por {nomeUn(m)}
                        {m?.tipo === 'papel' && <span className="font-normal text-slate-600"> · {numero(calc.quantidadeBase, 0)} {nomeUn(m)}s</span>}
                      </span>
                      {calc.custoPorPacote !== null && calc.custoPorPacote !== undefined && <span className="block">{moeda(calc.custoPorPacote, 2)} por pacote do fornecedor</span>}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
          <Botao variante="fantasma" onClick={() => setC({ ...c, itens: [...c.itens, itemVazio()] })}>
            + Adicionar item
          </Botao>
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <Campo rotulo="Frete geral da nota (R$)" ajuda="Rateado entre os itens">
            <Numero value={c.frete} onChange={(v) => setC({ ...c, frete: v })} />
          </Campo>
          <Campo rotulo="Outras despesas (R$)" ajuda="Seguro, descarga…">
            <Numero value={c.outrasDespesas} onChange={(v) => setC({ ...c, outrasDespesas: v })} />
          </Campo>
          <Campo rotulo="Desconto (R$)">
            <Numero value={c.desconto} onChange={(v) => setC({ ...c, desconto: v })} />
          </Campo>
          <Campo rotulo="Ratear por">
            <Selecao vazio={null} opcoes={[{ value: 'valor', label: 'Valor dos itens' }, { value: 'peso', label: 'Peso (kg)' }]} value={c.metodoRateio} onChange={(e) => setC({ ...c, metodoRateio: e.target.value })} />
          </Campo>
        </div>

        {previa && (
          <div className="rounded-lg border border-indigo-100 bg-indigo-50/50 p-4">
            <p className="mb-2 text-xs font-semibold uppercase text-indigo-700">Prévia do custo efetivo</p>
            <TabelaItens itens={previa.itens.map((it, i) => ({ ...it, id: i }))} />
            <p className="mt-2 text-right text-sm font-semibold">Total da nota: {moeda(previa.valorTotal)}</p>
          </div>
        )}

        <Campo rotulo="Observação">
          <Entrada value={c.observacao} onChange={(e) => setC({ ...c, observacao: e.target.value })} />
        </Campo>
        {c.corrigindo && (
          <Campo rotulo="Motivo da correção *" ajuda="A versão anterior fica guardada no histórico como “corrigida”.">
            <Entrada value={c.motivoCorrecao} onChange={(e) => setC({ ...c, motivoCorrecao: e.target.value })} placeholder="Ex.: quantidade digitada errada" />
          </Campo>
        )}
        <div className="flex justify-end gap-2">
          <Botao variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao onClick={salvar} disabled={c.corrigindo && !c.motivoCorrecao?.trim()}>
            {c.corrigindo ? 'Salvar correção' : 'Registrar compra'}
          </Botao>
        </div>
      </div>
    </Modal>
  )
}

function TabelaItens({ itens }) {
  return (
    <Tabela
      linhas={itens}
      colunas={[
        { titulo: 'Item', valor: (i) => i.materia?.nome },
        { titulo: 'Qtd. (base)', direita: true, valor: (i) => `${numero(i.quantidadeBase, 2)} ${unidadeFmt(i.materia?.unidadeBase)}` },
        { titulo: 'Peso', direita: true, valor: (i) => (i.pesoKg ? `${numero(i.pesoKg, 2)} kg` : '—') },
        { titulo: 'Mercadoria', direita: true, valor: (i) => moeda(i.valorMercadoria, 2) },
        { titulo: '+ Frete', direita: true, valor: (i) => moeda((i.freteItem || 0) + (i.rateio?.frete ?? i.rateioFrete ?? 0), 2) },
        { titulo: '+ IPI', direita: true, valor: (i) => moeda(i.ipiItem || 0, 2) },
        { titulo: '+ Desp.', direita: true, valor: (i) => moeda(i.rateio?.outrasDespesas ?? i.rateioOutras, 2) },
        { titulo: '− Desc.', direita: true, valor: (i) => moeda(i.rateio?.desconto ?? i.rateioDesconto, 2) },
        { titulo: 'Custo total', direita: true, valor: (i) => <strong>{moeda(i.custoTotal, 2)}</strong> },
        { titulo: 'Custo unit.', direita: true, valor: (i) => `${moeda(i.custoUnitarioBase, 4)}/${nomeUn(i.materia)}` },
        { titulo: 'Custo/kg', direita: true, valor: (i) => moeda(i.custoPorKg, 4) },
        { titulo: 'Custo/t', direita: true, valor: (i) => moeda(i.custoPorKg ? i.custoPorKg * 1000 : null, 2) },
      ]}
    />
  )
}

function DetalheCompra({ compra, aoFechar, executar, state }) {
  const [motivo, setMotivo] = useState('')
  const materias = porId(state.materias_primas)
  const itens = state.compra_itens.filter((i) => i.compraId === compra.id).map((i) => ({ ...i, materia: materias[i.materiaId] }))
  const estorno = state.estornos.find((e) => e.entidade === 'compras' && e.entidadeId === compra.id)
  const forn = state.fornecedores.find((f) => f.id === compra.fornecedorId)

  async function estornar() {
    await executar((db, st) => estornarCompra(db, st, compra.id, motivo), 'Compra excluída. Estoque e custos recalculados.')
    aoFechar()
  }

  return (
    <Modal titulo={`Compra · NF ${compra.numeroNf || 's/n'}`} aberto aoFechar={aoFechar} largo>
      <div className="space-y-4">
        <div className="grid gap-2 text-sm sm:grid-cols-4">
          <p>
            <span className="text-slate-500">Data:</span> {dataFmt(compra.data)}
          </p>
          <p>
            <span className="text-slate-500">Fornecedor:</span> {forn?.nome}
          </p>
          <p>
            <span className="text-slate-500">Rateio por:</span> {compra.metodoRateio}
          </p>
          <p>
            <span className="text-slate-500">Lançada em:</span> {new Date(compra.criadoEm).toLocaleString('pt-BR')}
          </p>
        </div>
        <TabelaItens itens={itens} />
        <div className="text-right text-sm">
          Frete {moeda(compra.frete, 2)} · Outras {moeda(compra.outrasDespesas, 2)} · Desconto {moeda(compra.desconto, 2)} · <strong>Total {moeda(compra.valorTotal, 2)}</strong>
        </div>
        {compra.observacao && <p className="text-sm text-slate-600">Obs.: {compra.observacao}</p>}
        {estorno ? (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {state.compras.some((x) => x.substituiId === compra.id) ? 'Corrigida' : 'Excluída'} em {new Date(estorno.criadoEm).toLocaleString('pt-BR')} — motivo: {estorno.motivo}
          </p>
        ) : (
          <div className="flex flex-wrap items-end gap-2 rounded-lg border border-red-100 p-3">
            <Campo rotulo="Motivo da exclusão" className="min-w-64 flex-1">
              <Entrada value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: nota lançada em duplicidade" />
            </Campo>
            <Botao variante="perigo" onClick={estornar} disabled={!motivo.trim()}>
              Excluir compra
            </Botao>
          </div>
        )}
      </div>
    </Modal>
  )
}
