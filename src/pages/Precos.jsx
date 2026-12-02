import { useState } from 'react'
import { useDados } from '../lib/dados/contexto.jsx'
import { definirPreco } from '../lib/dados/servicos.js'
import { analiseProduto, custosVigentes, historicoPrecos } from '../lib/dados/derivados.js'
import { analisarPreco, precoSugerido, markupParaMargem } from '../lib/calc/precificacao.js'
import { nivelMargem } from '../lib/calc/alertas.js'
import { moeda, numero, pctFmt, dataFmt, hojeISO } from '../lib/formato.js'
import { Botao, Campo, Card, COR_NIVEL, Entrada, Etiqueta, Linha, Modal, Numero, Pagina, ROTULO_NIVEL, Tabela } from '../components/ui.jsx'

export default function Precos() {
  const { state } = useDados()
  const [aberto, setAberto] = useState(null)
  const custos = custosVigentes(state)

  const linhas = state.produtos
    .filter((p) => p.ativo !== false)
    .map((p) => {
      const { custeio, preco, analise } = analiseProduto(state, p, custos)
      const par = { impostosPct: Number(p.impostosPct) || 0, despesasVarPct: Number(p.despesasVarPct) || 0, fretePorPacote: Number(p.fretePorPacote) || 0 }
      const sugerido = custeio?.completo && p.margemAlvoPct !== null ? precoSugerido({ ...par, custoPacote: custeio.custoPorPacote, margemAlvoPct: Number(p.margemAlvoPct) }) : null
      const nivel = analise ? nivelMargem({ margemContribuicao: analise.margemContribuicao, margemPct: analise.margemPct, margemMinimaPct: p.margemMinimaPct, margemCriticaPct: p.margemCriticaPct }) : null
      return { ...p, custeio, preco, analise, sugerido, nivel }
    })

  return (
    <Pagina titulo="Preços e margens" descricao="Custo de hoje × preço de venda cadastrado. O preço nunca é alterado automaticamente: o sistema apenas calcula e sugere.">
      <Card>
        <Tabela
          linhas={linhas}
          aoClicar={setAberto}
          vazio="Cadastre produtos e fichas técnicas."
          colunas={[
            { titulo: 'Produto', valor: (l) => <span className="font-medium whitespace-nowrap">{l.nome}</span> },
            { titulo: 'Custo/pacote', direita: true, valor: (l) => (l.custeio ? (l.custeio.completo ? moeda(l.custeio.custoPorPacote, 2) : <Etiqueta cor="amarelo">incompleto</Etiqueta>) : <Etiqueta cor="amarelo">sem ficha</Etiqueta>) },
            { titulo: 'Preço atual', direita: true, valor: (l) => (l.preco ? moeda(l.preco.preco, 2) : <Etiqueta cor="amarelo">definir</Etiqueta>) },
            { titulo: 'Margem R$', direita: true, valor: (l) => moeda(l.analise?.margemContribuicao, 2) },
            { titulo: 'Margem %', direita: true, valor: (l) => <strong>{pctFmt(l.analise?.margemPct)}</strong> },
            { titulo: 'Markup', direita: true, valor: (l) => (l.analise?.markup ? `${numero(l.analise.markup, 3)}×` : '—') },
            { titulo: 'Meta', direita: true, valor: (l) => pctFmt(l.margemAlvoPct) },
            { titulo: 'Preço sugerido', direita: true, valor: (l) => moeda(l.sugerido, 2) },
            { titulo: 'Situação', valor: (l) => (l.nivel ? <Etiqueta cor={COR_NIVEL[l.nivel]}>{ROTULO_NIVEL[l.nivel]}</Etiqueta> : l.analise ? <Etiqueta cor="verde">OK</Etiqueta> : null) },
          ]}
        />
      </Card>
      <p className="text-xs text-slate-500">
        Margem % = (preço − custo de produção − impostos − despesas variáveis − frete) ÷ preço. Preço sugerido = (custo + frete) ÷ (1 − impostos% − despesas% − margem desejada%).
      </p>
      {aberto && <DetalhePreco produto={aberto} aoFechar={() => setAberto(null)} />}
    </Pagina>
  )
}

function DetalhePreco({ produto, aoFechar }) {
  const { state, executar } = useDados()
  const p = state.produtos.find((x) => x.id === produto.id)
  const { custeio, preco } = analiseProduto(state, p)
  const [novo, setNovo] = useState({ preco: '', data: hojeISO(), motivo: '' })
  const par = { impostosPct: Number(p.impostosPct) || 0, despesasVarPct: Number(p.despesasVarPct) || 0, fretePorPacote: Number(p.fretePorPacote) || 0 }
  const custo = custeio?.custoPorPacote
  const precoTeste = Number(novo.preco) || preco?.preco
  const a = custo && precoTeste ? analisarPreco({ ...par, custoPacote: custo, preco: precoTeste }) : null
  const hist = historicoPrecos(state, p.id)

  async function salvar() {
    await executar((db, st) => definirPreco(db, st, { produtoId: p.id, ...novo }), 'Novo preço registrado.')
    aoFechar()
  }

  const metas = [p.margemCriticaPct, p.margemMinimaPct, p.margemAlvoPct, 40, 50].filter((x, i, arr) => x !== null && x !== undefined && arr.indexOf(x) === i).sort((x, y) => x - y)

  return (
    <Modal titulo={`Preço — ${p.nome}`} aberto aoFechar={aoFechar} largo>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {a ? (
            <div className="text-sm">
              <p className="mb-2 text-xs font-semibold uppercase text-slate-500">{novo.preco ? 'Simulando novo preço' : 'Preço atual'} — por pacote</p>
              <Linha rotulo="Preço de venda" valor={moeda(a.preco, 2)} />
              <Linha rotulo={`− Impostos (${pctFmt(par.impostosPct)})`} valor={moeda(a.impostos, 2)} />
              <Linha rotulo={`− Despesas variáveis (${pctFmt(par.despesasVarPct)} + frete ${moeda(par.fretePorPacote, 2)})`} valor={moeda(a.despesasVar, 2)} />
              <Linha rotulo="− Custo de produção" valor={moeda(a.custoPacote, 2)} />
              <Linha rotulo="= Margem de contribuição" valor={moeda(a.margemContribuicao, 2)} forte />
              <Linha rotulo="Margem %" valor={pctFmt(a.margemPct, 2)} forte />
              <Linha rotulo="Lucro bruto (preço − impostos − custo)" valor={moeda(a.lucroBruto, 2)} />
              <Linha rotulo="Markup (preço ÷ custo)" valor={`${numero(a.markup, 4)}×`} />
            </div>
          ) : (
            <p className="text-sm text-slate-500">{custeio ? 'Defina um preço.' : 'Cadastre a ficha técnica primeiro.'}</p>
          )}
          {custo && (
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Preço necessário para cada margem</p>
              <Tabela
                chave={(m) => m}
                linhas={metas}
                colunas={[
                  { titulo: 'Margem', valor: (m) => pctFmt(m, 0) },
                  { titulo: 'Markup', direita: true, valor: (m) => `${numero(markupParaMargem({ ...par, margemAlvoPct: m }), 4)}×` },
                  { titulo: 'Preço', direita: true, valor: (m) => moeda(precoSugerido({ ...par, custoPacote: custo, margemAlvoPct: m }), 2) },
                ]}
              />
            </div>
          )}
        </div>
        <div className="space-y-4">
          <div className="space-y-3 rounded-lg border border-slate-200 p-4">
            <p className="text-sm font-semibold">Definir novo preço</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Campo rotulo="Preço por pacote (R$)">
                <Numero value={novo.preco} onChange={(v) => setNovo({ ...novo, preco: v })} />
              </Campo>
              <Campo rotulo="Vigente a partir de">
                <Entrada type="date" value={novo.data} onChange={(e) => setNovo({ ...novo, data: e.target.value })} />
              </Campo>
            </div>
            <Campo rotulo="Motivo">
              <Entrada value={novo.motivo} onChange={(e) => setNovo({ ...novo, motivo: e.target.value })} />
            </Campo>
            <p className="text-xs text-slate-500">O custo de hoje ({moeda(custo, 4)}) fica gravado junto com o preço, como referência para os alertas.</p>
            <div className="flex justify-end">
              <Botao onClick={salvar} disabled={!(Number(novo.preco) > 0) || !custeio?.completo}>
                Salvar preço
              </Botao>
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Histórico de preços</p>
            <Tabela
              linhas={hist}
              vazio="Nenhum preço definido."
              colunas={[
                { titulo: 'Desde', valor: (h) => dataFmt(h.data) },
                { titulo: 'Preço', direita: true, valor: (h) => moeda(h.preco, 2) },
                { titulo: 'Custo na época', direita: true, valor: (h) => moeda(h.custoReferencia, 2) },
                { titulo: 'Motivo', valor: (h) => h.motivo || '—' },
              ]}
            />
          </div>
        </div>
      </div>
    </Modal>
  )
}
