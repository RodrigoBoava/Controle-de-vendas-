import { useState } from 'react'
import { useDados } from '../lib/dados/contexto.jsx'
import { ajustarEstoque } from '../lib/dados/servicos.js'
import { custosVigentes, movimentosAtivos, porId, saldoMaterias, saldoProdutos, custeioProduto, ativos } from '../lib/dados/derivados.js'
import { pesoFolhaKg } from '../lib/calc/papel.js'
import { moeda, numero, dataFmt, unidadeFmt } from '../lib/formato.js'
import { Alternar, Botao, Campo, Card, Entrada, Etiqueta, Indicador, Modal, Numero, Pagina, Selecao, Tabela } from '../components/ui.jsx'

const TIPOS = { compra: ['Compra', 'verde'], venda: ['Venda', 'azul'], producao_consumo: ['Consumo produção', 'azul'], producao_entrada: ['Produção', 'verde'], perda: ['Perda', 'vermelho'], ajuste: ['Ajuste', 'amarelo'], estorno: ['Estorno', 'cinza'] }

export default function Estoque() {
  const { state, executar } = useDados()
  const [filtro, setFiltro] = useState('')
  const [ajuste, setAjuste] = useState(null)
  const [verTudo, setVerTudo] = useState(false)
  const sm = saldoMaterias(state)
  const sp = saldoProdutos(state)
  const custos = custosVigentes(state)
  const materias = porId(state.materias_primas)
  const produtos = porId(state.produtos)

  // Só o que está em uso: cadastros ativos (e algum arquivado que ainda tenha saldo).
  // Excluídos e versões antigas ficam escondidos, a não ser que peça para ver.
  const [verArquivados, setVerArquivados] = useState(false)
  const emUso = (lista, saldos) =>
    lista
      .filter((x) => verArquivados || (!x.excluidoEm && (x.ativo !== false || Math.abs(saldos[x.id] || 0) > 1e-9)))
      .sort((a, b) => a.nome.localeCompare(b.nome))
  const listaMaterias = emUso(state.materias_primas, sm)
  const listaProdutos = emUso(state.produtos, sp)
  const arquivados = state.materias_primas.length + state.produtos.length - (verArquivados ? 0 : listaMaterias.length + listaProdutos.length)

  const valorMaterias = listaMaterias.reduce((s, m) => s + (sm[m.id] || 0) * (custos[m.id]?.custoUnitarioBase || 0), 0)
  // Revenda fica de fora: o valor dela já está na matéria-prima.
  const valorProdutos = listaProdutos.filter((p) => !p.revenda).reduce((s, p) => s + (sp[p.id] || 0) * (custeioProduto(state, p.id, { custos })?.custoPorPacote || 0), 0)

  const movs = [...(verTudo ? state.movimentos_estoque : movimentosAtivos(state))]
    .filter((m) => !filtro || m.materiaId === filtro || m.produtoId === filtro)
    .sort((a, b) => `${b.data}${b.criadoEm}`.localeCompare(`${a.data}${a.criadoEm}`))
    .slice(0, 300)

  async function salvarAjuste() {
    const saldo = ajuste.materiaId ? sm[ajuste.materiaId] || 0 : sp[ajuste.produtoId] || 0
    const diferenca = Number(ajuste.contado) - saldo
    await executar((db) => ajustarEstoque(db, { ...ajuste, diferenca }), 'Ajuste de inventário registrado.')
    setAjuste(null)
  }

  const opcoesItens = [...ativos(state.materias_primas).map((m) => ({ value: m.id, label: `Matéria: ${m.nome}` })), ...ativos(state.produtos).map((p) => ({ value: p.id, label: `Produto: ${p.nome}` }))]

  return (
    <Pagina
      titulo="Estoque"
      descricao="Saldo calculado a partir de todas as movimentações (compras, consumo na produção, perdas, ajustes e estornos). Nenhum saldo é digitado diretamente."
      acoes={
        <Botao variante="secundario" onClick={() => setAjuste({ alvo: '', materiaId: null, produtoId: null, contado: '', motivo: '' })}>
          Ajuste de inventário
        </Botao>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Indicador rotulo="Matéria-prima em estoque (custo vigente)" valor={moeda(valorMaterias, 2)} />
        <Indicador rotulo="Produtos acabados (custo atual)" valor={moeda(valorProdutos, 2)} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card
          titulo="Matérias-primas"
          acoes={(arquivados > 0 || verArquivados) && <Alternar rotulo="Mostrar arquivados" marcado={verArquivados} aoMudar={setVerArquivados} />}
        >
          <Tabela
            linhas={listaMaterias}
            colunas={[
              { titulo: 'Item', valor: (m) => m.nome },
              {
                titulo: 'Saldo',
                direita: true,
                valor: (m) => (
                  <span className={m.estoqueMinimo && (sm[m.id] || 0) < m.estoqueMinimo ? 'font-semibold text-red-600' : ''}>
                    {numero(sm[m.id] || 0, 2)} {unidadeFmt(m.unidadeBase)}
                  </span>
                ),
              },
              { titulo: 'Peso', direita: true, valor: (m) => (m.tipo === 'papel' ? `${numero((sm[m.id] || 0) * pesoFolhaKg(m), 1)} kg` : '—') },
              { titulo: 'Valor', direita: true, valor: (m) => moeda((sm[m.id] || 0) * (custos[m.id]?.custoUnitarioBase || 0), 2) },
            ]}
          />
        </Card>
        <Card titulo="Produtos acabados">
          <Tabela
            linhas={listaProdutos}
            colunas={[
              { titulo: 'Produto', valor: (p) => <>{p.nome}{p.revenda && <Etiqueta cor="azul" className="ml-2">Revenda</Etiqueta>}</> },
              {
                titulo: 'Saldo',
                direita: true,
                valor: (p) => (
                  <span className={(sp[p.id] || 0) < 0 ? 'font-semibold text-red-600' : ''}>
                    {numero(sp[p.id] || 0)} pacotes{p.revenda && <span className="block text-xs font-normal text-slate-400">pela matéria-prima</span>}
                  </span>
                ),
              },
            ]}
          />
        </Card>
      </div>
      <Card
        titulo="Movimentações"
        acoes={
          <div className="flex flex-wrap items-center gap-4">
            <Alternar rotulo="Mostrar excluídos e estornos" marcado={verTudo} aoMudar={setVerTudo} />
            <Selecao className="max-w-xs" vazio="Todos os itens" opcoes={opcoesItens} value={filtro} onChange={(e) => setFiltro(e.target.value)} />
          </div>
        }
      >
        <Tabela
          linhas={movs}
          colunas={[
            { titulo: 'Data', valor: (m) => dataFmt(m.data) },
            { titulo: 'Tipo', valor: (m) => <Etiqueta cor={TIPOS[m.tipo]?.[1]}>{TIPOS[m.tipo]?.[0] || m.tipo}</Etiqueta> },
            { titulo: 'Item', valor: (m) => materias[m.materiaId]?.nome || produtos[m.produtoId]?.nome },
            { titulo: 'Quantidade', direita: true, valor: (m) => <span className={m.quantidade < 0 ? 'text-red-600' : 'text-emerald-700'}>{m.quantidade > 0 ? '+' : ''}{numero(m.quantidade, 3)} {m.materiaId ? unidadeFmt(materias[m.materiaId]?.unidadeBase) : 'pct'}</span> },
            { titulo: 'Custo unit.', direita: true, valor: (m) => moeda(m.custoUnitario) },
            { titulo: 'Observação', valor: (m) => <span className="text-slate-500">{m.observacao}</span> },
          ]}
        />
      </Card>

      <Modal titulo="Ajuste de inventário" aberto={!!ajuste} aoFechar={() => setAjuste(null)}>
        {ajuste && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500">Informe a quantidade contada fisicamente. O sistema grava apenas a diferença, com o motivo.</p>
            <Campo rotulo="Item">
              <Selecao
                opcoes={opcoesItens}
                value={ajuste.alvo}
                onChange={(e) => {
                  const v = e.target.value
                  setAjuste({ ...ajuste, alvo: v, materiaId: materias[v] ? v : null, produtoId: produtos[v] ? v : null })
                }}
              />
            </Campo>
            {ajuste.alvo && (
              <p className="text-sm">
                Saldo no sistema: <strong>{numero(ajuste.materiaId ? sm[ajuste.materiaId] || 0 : sp[ajuste.produtoId] || 0, 3)}</strong>
              </p>
            )}
            <Campo rotulo="Quantidade contada">
              <Numero value={ajuste.contado} onChange={(v) => setAjuste({ ...ajuste, contado: v })} />
            </Campo>
            <Campo rotulo="Motivo *">
              <Entrada value={ajuste.motivo} onChange={(e) => setAjuste({ ...ajuste, motivo: e.target.value })} placeholder="Ex.: inventário mensal" />
            </Campo>
            <div className="flex justify-end gap-2">
              <Botao variante="secundario" onClick={() => setAjuste(null)}>
                Cancelar
              </Botao>
              <Botao onClick={salvarAjuste} disabled={!ajuste.alvo || ajuste.contado === ''}>
                Registrar ajuste
              </Botao>
            </div>
          </div>
        )}
      </Modal>
    </Pagina>
  )
}
