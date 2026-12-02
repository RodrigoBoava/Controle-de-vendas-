import { useState } from 'react'
import { useDados } from '../lib/dados/contexto.jsx'
import { registrarPerda, estornarPerda } from '../lib/dados/servicos.js'
import { estornados, porId, ativos } from '../lib/dados/derivados.js'
import { moeda, numero, dataFmt, hojeISO, unidadeFmt, pctFmt } from '../lib/formato.js'
import Confirmar from '../components/Confirmar.jsx'
import { Acoes, Alternar, Botao, BotaoAcao, Campo, Card, Entrada, Etiqueta, Indicador, Modal, Numero, Pagina, Selecao, Tabela } from '../components/ui.jsx'

export default function Perdas() {
  const { state, executar } = useDados()
  const [form, setForm] = useState(null)
  const [excluir, setExcluir] = useState(null)
  const [verExcluidas, setVerExcluidas] = useState(false)
  const est = estornados(state)
  const materias = porId(state.materias_primas)
  const produtos = porId(state.produtos)

  const perdas = state.perdas.map((x) => ({ ...x, _apagado: est.has(`perdas:${x.id}`) })).sort((a, b) => `${b.data}${b.criadoEm}`.localeCompare(`${a.data}${a.criadoEm}`))
  const validas = perdas.filter((x) => !x._apagado)
  const producoes = state.producoes.filter((p) => !est.has(`producoes:${p.id}`))

  const custoPerdas = validas.reduce((s, x) => s + (x.custoTotal || 0), 0)
  const desperdicioPrevisto = producoes.reduce((s, p) => s + p.custoDesperdicioPrevisto, 0)
  const custoRefugo = producoes.reduce((s, p) => s + p.pacotesRefugados * p.custoPorPacotePrevisto, 0)

  const porProduto = state.produtos
    .map((prod) => {
      const ps = producoes.filter((p) => p.produtoId === prod.id)
      const pac = ps.reduce((s, p) => s + p.pacotes, 0)
      const ref = ps.reduce((s, p) => s + p.pacotesRefugados, 0)
      return {
        id: prod.id,
        nome: prod.nome,
        producoes: ps.length,
        pacotes: pac,
        refugo: ref,
        refugoPct: pac ? (ref / pac) * 100 : null,
        previsto: ps.reduce((s, p) => s + p.custoDesperdicioPrevisto, 0),
        extras: ps.reduce((s, p) => s + p.custoPerdasExtras, 0),
        custoRefugo: ps.reduce((s, p) => s + p.pacotesRefugados * p.custoPorPacotePrevisto, 0),
      }
    })
    .filter((x) => x.producoes)

  async function salvar() {
    const dados = form.alvo && materias[form.alvo] ? { materiaId: form.alvo } : { produtoId: form.alvo }
    await executar((db, st) => registrarPerda(db, st, { ...form, ...dados }), 'Perda registrada.')
    setForm(null)
  }

  return (
    <Pagina
      titulo="Perdas e desperdício"
      descricao="Desperdício previsto (definido na ficha técnica), perdas extras na produção, pacotes refugados e perdas avulsas de estoque — todos com custo."
      acoes={<Botao onClick={() => setForm({ alvo: '', quantidade: '', motivo: '', data: hojeISO() })}>+ Registrar perda avulsa</Botao>}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Indicador rotulo="Desperdício previsto nas produções" valor={moeda(desperdicioPrevisto, 2)} detalhe="Já incluso no custo dos produtos" />
        <Indicador rotulo="Perdas registradas" valor={moeda(custoPerdas, 2)} detalhe="Extras de produção + avulsas" cor="text-red-600" />
        <Indicador rotulo="Pacotes refugados" valor={moeda(custoRefugo, 2)} detalhe="Pelo custo previsto do pacote" cor="text-red-600" />
      </div>
      <Card titulo="Por produto">
        <Tabela
          linhas={porProduto}
          vazio="Nenhuma produção registrada ainda."
          colunas={[
            { titulo: 'Produto', valor: (x) => x.nome },
            { titulo: 'Produções', direita: true, valor: (x) => x.producoes },
            { titulo: 'Pacotes', direita: true, valor: (x) => numero(x.pacotes) },
            { titulo: 'Refugo', direita: true, valor: (x) => `${numero(x.refugo)} (${pctFmt(x.refugoPct)})` },
            { titulo: 'Desperdício previsto', direita: true, valor: (x) => moeda(x.previsto, 2) },
            { titulo: 'Perdas extras', direita: true, valor: (x) => moeda(x.extras, 2) },
            { titulo: 'Custo do refugo', direita: true, valor: (x) => moeda(x.custoRefugo, 2) },
          ]}
        />
      </Card>
      <Card titulo="Perdas registradas" acoes={<Alternar rotulo="Mostrar excluídas" marcado={verExcluidas} aoMudar={setVerExcluidas} />}>
        <Tabela
          linhas={perdas.filter((x) => verExcluidas || !x._apagado)}
          colunas={[
            { titulo: 'Data', valor: (x) => dataFmt(x.data) },
            { titulo: 'Item', valor: (x) => materias[x.materiaId]?.nome || produtos[x.produtoId]?.nome },
            { titulo: 'Origem', valor: (x) => (x.producaoId ? <Etiqueta cor="azul">Produção</Etiqueta> : <Etiqueta>Avulsa</Etiqueta>) },
            { titulo: 'Quantidade', direita: true, valor: (x) => `${numero(x.quantidade, 3)} ${unidadeFmt(x.unidade)}` },
            { titulo: 'Custo unit.', direita: true, valor: (x) => moeda(x.custoUnitario) },
            { titulo: 'Custo', direita: true, valor: (x) => moeda(x.custoTotal, 2) },
            { titulo: 'Motivo', valor: (x) => x.motivo },
            {
              titulo: '',
              valor: (x) =>
                x._apagado ? (
                  <Etiqueta cor="vermelho">Excluída</Etiqueta>
                ) : x.producaoId ? (
                  <span className="text-xs text-slate-400">editar pela produção</span>
                ) : (
                  <Acoes>
                    <BotaoAcao cor="perigo" onClick={() => setExcluir(x)}>
                      Excluir
                    </BotaoAcao>
                  </Acoes>
                ),
            },
          ]}
        />
      </Card>

      <Confirmar
        aberto={!!excluir}
        titulo="Excluir esta perda?"
        mensagem="A quantidade volta para o estoque. A perda sai da lista, mas fica no histórico com o motivo."
        rotuloBotao="Excluir perda"
        pedirMotivo
        aoConfirmar={(motivo) => executar((db, st) => estornarPerda(db, st, excluir.id, motivo), 'Perda excluída.')}
        aoFechar={() => setExcluir(null)}
      />
      <Modal titulo="Registrar perda avulsa" aberto={!!form} aoFechar={() => setForm(null)}>
        {form && (
          <div className="space-y-4">
            <Campo rotulo="Item">
              <Selecao opcoes={[...ativos(state.materias_primas).map((m) => ({ value: m.id, label: `Matéria: ${m.nome}` })), ...ativos(state.produtos).map((p) => ({ value: p.id, label: `Produto acabado: ${p.nome} (pacotes)` }))]} value={form.alvo} onChange={(e) => setForm({ ...form, alvo: e.target.value })} />
            </Campo>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Campo rotulo={`Quantidade (${materias[form.alvo] ? unidadeFmt(materias[form.alvo].unidadeBase) : 'pacotes'})`}>
                <Numero value={form.quantidade} onChange={(v) => setForm({ ...form, quantidade: v })} />
              </Campo>
              <Campo rotulo="Data">
                <Entrada type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} />
              </Campo>
            </div>
            <Campo rotulo="Motivo *">
              <Entrada value={form.motivo} onChange={(e) => setForm({ ...form, motivo: e.target.value })} placeholder="Ex.: papel molhado no depósito" />
            </Campo>
            <div className="flex justify-end gap-2">
              <Botao variante="secundario" onClick={() => setForm(null)}>
                Cancelar
              </Botao>
              <Botao onClick={salvar}>Registrar</Botao>
            </div>
          </div>
        )}
      </Modal>
    </Pagina>
  )
}
