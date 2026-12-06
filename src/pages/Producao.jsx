import { useState } from 'react'
import { useDados } from '../lib/dados/contexto.jsx'
import { registrarProducao, estornarProducao, corrigirProducao } from '../lib/dados/servicos.js'
import { custeioProduto, custosVigentes, porId, saldoMaterias, situacao, ativos } from '../lib/dados/derivados.js'
import { moeda, numero, dataFmt, hojeISO, unidadeFmt, pctFmt } from '../lib/formato.js'
import Confirmar from '../components/Confirmar.jsx'
import { Acoes, Alternar, Botao, BotaoAcao, Campo, Card, Entrada, Etiqueta, Linha, Modal, Numero, Pagina, Selecao, Tabela } from '../components/ui.jsx'
import DetalheCusto from '../components/DetalheCusto.jsx'

export default function Producao() {
  const { state, executar } = useDados()
  const [form, setForm] = useState(null)
  const [detalhe, setDetalhe] = useState(null)
  const [excluir, setExcluir] = useState(null)
  const [verExcluidas, setVerExcluidas] = useState(false)
  const produtos = porId(state.produtos)
  // Só produtos fabricados (revenda não passa pela produção).
  const fabricados = ativos(state.produtos).filter((p) => !p.revenda)

  const lista = [...state.producoes]
    .sort((a, b) => `${b.data}${b.criadoEm}`.localeCompare(`${a.data}${a.criadoEm}`))
    .map((p) => ({ ...p, situacao: situacao(state, 'producoes', p.id) }))
    .map((p) => ({ ...p, _apagado: p.situacao !== 'ativa' }))
    .filter((p) => verExcluidas || p.situacao === 'ativa')

  function corrigir(p) {
    const perdasExtras = state.perdas.filter((x) => x.producaoId === p.id).map((x) => ({ materiaId: x.materiaId, quantidade: x.quantidade, motivo: x.motivo }))
    setForm({ produtoId: p.produtoId, data: p.data, pacotes: p.pacotes, pacotesRefugados: p.pacotesRefugados, perdasExtras, observacao: p.observacao, corrigindo: p.id, motivoCorrecao: '' })
  }

  return (
    <Pagina
      titulo="Produção"
      descricao="Cada produção grava o custo vigente na data (retrato). Mudanças futuras de preço de matéria-prima ou de ficha técnica não alteram produções já registradas. Ao editar ou excluir, a versão anterior fica no histórico com o motivo."
      acoes={<Botao onClick={() => setForm({ produtoId: fabricados[0]?.id || '', data: hojeISO(), pacotes: '', pacotesRefugados: '', perdasExtras: [], observacao: '' })}>+ Registrar produção</Botao>}
    >
      <Card acoes={<Alternar rotulo="Mostrar excluídas e corrigidas" marcado={verExcluidas} aoMudar={setVerExcluidas} />}>
        <Tabela
          linhas={lista}
          aoClicar={setDetalhe}
          vazio="Nenhuma produção registrada."
          colunas={[
            { titulo: 'Data', valor: (p) => dataFmt(p.data) },
            { titulo: 'Produto', valor: (p) => produtos[p.produtoId]?.nome },
            { titulo: 'Ficha', valor: (p) => `v${p.fichaVersao}` },
            { titulo: 'Pacotes', direita: true, valor: (p) => numero(p.pacotes) },
            { titulo: 'Refugo', direita: true, valor: (p) => (p.pacotesRefugados ? <span className="text-red-600">{numero(p.pacotesRefugados)}</span> : '0') },
            { titulo: 'Perdas extras', direita: true, valor: (p) => moeda(p.custoPerdasExtras, 2) },
            { titulo: 'Custo total', direita: true, valor: (p) => <strong>{moeda(p.custoTotal, 2)}</strong> },
            { titulo: 'Previsto/pct', direita: true, valor: (p) => moeda(p.custoPorPacotePrevisto, 2) },
            { titulo: 'Real/pct bom', direita: true, valor: (p) => moeda(p.custoPorPacoteReal, 2) },
            {
              titulo: '',
              valor: (p) =>
                p.situacao === 'ativa' ? (
                  <Acoes>
                    <BotaoAcao onClick={() => corrigir(p)}>Editar</BotaoAcao>
                    <BotaoAcao cor="perigo" onClick={() => setExcluir(p)}>
                      Excluir
                    </BotaoAcao>
                  </Acoes>
                ) : (
                  <Etiqueta cor={p.situacao === 'corrigida' ? 'amarelo' : 'vermelho'}>{p.situacao === 'corrigida' ? 'Corrigida' : 'Excluída'}</Etiqueta>
                ),
            },
          ]}
        />
      </Card>
      {form && <NovaProducao form={form} setForm={setForm} state={state} executar={executar} />}
      <Confirmar
        aberto={!!excluir}
        titulo="Excluir esta produção?"
        mensagem="A matéria-prima consumida volta para o estoque e os pacotes produzidos saem. A produção sai da lista, mas fica guardada no histórico com o motivo."
        rotuloBotao="Excluir produção"
        pedirMotivo
        aoConfirmar={(motivo) => executar((db, st) => estornarProducao(db, st, excluir.id, motivo), 'Produção excluída. Estoque atualizado.')}
        aoFechar={() => setExcluir(null)}
      />
      {detalhe && <DetalheProducao p={detalhe} aoFechar={() => setDetalhe(null)} state={state} executar={executar} />}
    </Pagina>
  )
}

function NovaProducao({ form, setForm, state, executar }) {
  const fabricados = ativos(state.produtos).filter((p) => !p.revenda)
  const custeio = form.produtoId ? custeioProduto(state, form.produtoId, { custos: custosVigentes(state, { ateData: form.data }) }) : null
  const saldos = saldoMaterias(state)
  const materias = porId(state.materias_primas)
  const q = Number(form.pacotes) || 0
  const faltas = (custeio?.linhas || []).filter((l) => l.tipo !== 'custo' && (l.quantidadeLiquida + l.quantidadeDesperdicio) * q > (saldos[l.materiaId] || 0) + 1e-9)

  async function salvar() {
    if (form.corrigindo) await executar((db, st) => corrigirProducao(db, st, form.corrigindo, form, form.motivoCorrecao), 'Produção corrigida. Estoque atualizado.')
    else await executar((db, st) => registrarProducao(db, st, form), 'Produção registrada. Estoque atualizado.')
    setForm(null)
  }

  return (
    <Modal titulo={form.corrigindo ? 'Editar produção' : 'Registrar produção'} aberto aoFechar={() => setForm(null)} largo>
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <Campo rotulo="Produto *" className="sm:col-span-2">
            <Selecao opcoes={fabricados.map((p) => ({ value: p.id, label: p.nome }))} value={form.produtoId} onChange={(e) => setForm({ ...form, produtoId: e.target.value })} />
          </Campo>
          <Campo rotulo="Data *">
            <Entrada type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} />
          </Campo>
          <div />
          <Campo rotulo="Pacotes produzidos *" ajuda="Total, incluindo refugados">
            <Numero value={form.pacotes} onChange={(v) => setForm({ ...form, pacotes: v })} />
          </Campo>
          <Campo rotulo="Pacotes refugados" ajuda="Com defeito / descartados">
            <Numero value={form.pacotesRefugados} onChange={(v) => setForm({ ...form, pacotesRefugados: v })} />
          </Campo>
          <Campo rotulo="Observação" className="sm:col-span-2">
            <Entrada value={form.observacao} onChange={(e) => setForm({ ...form, observacao: e.target.value })} />
          </Campo>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase text-slate-500">Perdas além do previsto na ficha (opcional)</p>
          {form.perdasExtras.map((x, i) => (
            <div key={i} className="grid grid-cols-1 items-end gap-2 sm:grid-cols-12">
              <Campo rotulo="Matéria-prima" className="sm:col-span-4">
                <Selecao opcoes={ativos(state.materias_primas).map((m) => ({ value: m.id, label: m.nome }))} value={x.materiaId} onChange={(e) => setForm({ ...form, perdasExtras: form.perdasExtras.map((y, j) => (j === i ? { ...y, materiaId: e.target.value } : y)) })} />
              </Campo>
              <Campo rotulo={`Quantidade (${unidadeFmt(materias[x.materiaId]?.unidadeBase || 'un')})`} className="sm:col-span-3">
                <Numero value={x.quantidade} onChange={(v) => setForm({ ...form, perdasExtras: form.perdasExtras.map((y, j) => (j === i ? { ...y, quantidade: v } : y)) })} />
              </Campo>
              <Campo rotulo="Motivo" className="sm:col-span-4">
                <Entrada value={x.motivo} onChange={(e) => setForm({ ...form, perdasExtras: form.perdasExtras.map((y, j) => (j === i ? { ...y, motivo: e.target.value } : y)) })} />
              </Campo>
              <Botao variante="perigo" className="w-full sm:col-span-1 sm:w-auto" onClick={() => setForm({ ...form, perdasExtras: form.perdasExtras.filter((_, j) => j !== i) })}>
                <span className="sm:hidden">Remover</span>
                <span className="hidden sm:inline" aria-label="Remover">×</span>
              </Botao>
            </div>
          ))}
          <Botao variante="fantasma" onClick={() => setForm({ ...form, perdasExtras: [...form.perdasExtras, { materiaId: '', quantidade: '', motivo: '' }] })}>
            + Registrar perda extra
          </Botao>
        </div>

        {custeio && q > 0 && (
          <div className="rounded-lg border border-indigo-100 bg-indigo-50/40 p-4">
            <p className="mb-2 text-xs font-semibold uppercase text-indigo-700">Custo que será gravado (ficha v{custeio.ficha.versao}, custos vigentes em {dataFmt(form.data)})</p>
            <DetalheCusto custeio={custeio} pacotes={q} />
          </div>
        )}
        {faltas.length > 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Atenção: o estoque registrado não cobre {faltas.map((l) => l.nome).join(', ')}. A produção pode ser registrada, mas o saldo ficará negativo — confira se todas as compras foram lançadas.</p>}
        {form.corrigindo && (
          <Campo rotulo="Motivo da correção *" ajuda="A versão anterior fica guardada no histórico como “corrigida”. O custo é recalculado com os valores vigentes na data informada.">
            <Entrada value={form.motivoCorrecao} onChange={(e) => setForm({ ...form, motivoCorrecao: e.target.value })} />
          </Campo>
        )}
        <div className="flex justify-end gap-2">
          <Botao variante="secundario" onClick={() => setForm(null)}>
            Cancelar
          </Botao>
          <Botao onClick={salvar} disabled={!custeio?.completo || !(q > 0) || (form.corrigindo && !form.motivoCorrecao?.trim())}>
            {form.corrigindo ? 'Salvar correção' : 'Registrar produção'}
          </Botao>
        </div>
      </div>
    </Modal>
  )
}

function DetalheProducao({ p, aoFechar, state, executar }) {
  const [motivo, setMotivo] = useState('')
  const produto = state.produtos.find((x) => x.id === p.produtoId)
  const estorno = state.estornos.find((e) => e.entidade === 'producoes' && e.entidadeId === p.id)
  const perdas = state.perdas.filter((x) => x.producaoId === p.id)
  const materias = porId(state.materias_primas)

  async function estornar() {
    await executar((db, st) => estornarProducao(db, st, p.id, motivo), 'Produção excluída.')
    aoFechar()
  }

  return (
    <Modal titulo={`Produção ${dataFmt(p.data)} · ${produto?.nome}`} aberto aoFechar={aoFechar} largo>
      <div className="space-y-4">
        <p className="rounded bg-slate-100 p-2 text-xs text-slate-600">Valores gravados no momento do registro ({new Date(p.criadoEm).toLocaleString('pt-BR')}), com a ficha v{p.fichaVersao}. Eles não mudam com novas compras ou novas versões da ficha.</p>
        <Tabela
          chave={(l, i) => i}
          linhas={p.detalhe}
          colunas={[
            { titulo: 'Componente', valor: (l) => l.nome },
            { titulo: 'Qtd./pacote', direita: true, valor: (l) => (l.tipo === 'custo' ? '—' : `${numero(l.quantidadePorPacote, 4)} ${unidadeFmt(l.unidade)}`) },
            { titulo: 'Desperd.', direita: true, valor: (l) => (l.tipo === 'custo' ? '—' : pctFmt(l.desperdicioPct)) },
            { titulo: 'Custo unit.', direita: true, valor: (l) => moeda(l.custoUnitario, 4) },
            { titulo: 'Custo/pacote', direita: true, valor: (l) => moeda(l.custoPorPacote, 4) },
            { titulo: 'Origem', valor: (l) => (l.origem ? <span className="text-xs text-slate-500">Compra {dataFmt(l.origem.data)} · {l.origem.fornecedorNome} · NF {l.origem.numeroNf || 's/n'}</span> : <span className="text-xs text-slate-500">Ficha técnica</span>) },
          ]}
        />
        {perdas.length > 0 && (
          <div className="text-sm">
            <p className="font-medium">Perdas extras</p>
            {perdas.map((x) => (
              <p key={x.id} className="text-slate-600">
                {numero(x.quantidade, 3)} {unidadeFmt(x.unidade)} de {materias[x.materiaId]?.nome} — {x.motivo} ({moeda(x.custoTotal, 2)})
              </p>
            ))}
          </div>
        )}
        <div className="ml-auto max-w-sm text-sm">
          <Linha rotulo={`Materiais (${numero(p.pacotes)} pct)`} valor={moeda(p.custoMateriais, 2)} sub={`inclui ${moeda(p.custoDesperdicioPrevisto, 2)} de desperdício previsto`} />
          <Linha rotulo="Custos adicionais" valor={moeda(p.custoAdicionais, 2)} />
          <Linha rotulo="Perdas extras" valor={moeda(p.custoPerdasExtras, 2)} />
          <Linha rotulo="Custo total" valor={moeda(p.custoTotal, 2)} forte />
          <Linha rotulo="Custo previsto por pacote" valor={moeda(p.custoPorPacotePrevisto, 4)} />
          <Linha rotulo={`Custo real por pacote bom (${numero(p.pacotesBons)})`} valor={moeda(p.custoPorPacoteReal, 4)} forte />
        </div>
        {estorno ? (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.producoes.some((x) => x.substituiId === p.id) ? 'Corrigida' : 'Excluída'} — motivo: {estorno.motivo}</p>
        ) : (
          <div className="flex flex-wrap items-end gap-2 rounded-lg border border-red-100 p-3">
            <Campo rotulo="Motivo da exclusão" className="min-w-64 flex-1">
              <Entrada value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            </Campo>
            <Botao variante="perigo" onClick={estornar} disabled={!motivo.trim()}>
              Excluir produção
            </Botao>
          </div>
        )}
      </div>
    </Modal>
  )
}
