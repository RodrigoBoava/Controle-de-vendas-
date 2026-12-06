import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useDados } from '../lib/dados/contexto.jsx'
import { cancelarRecebimento, cancelarVenda, corrigirVenda, precoPadraoPacote, registrarRecebimento, registrarVenda, salvarCliente } from '../lib/dados/servicos.js'
import { ativos, custosVigentes, fichaAtual, financeiroVendas, porId, resultadoProduto, saldoProdutos, situacao, vendasAtivas } from '../lib/dados/derivados.js'
import { FORMAS_PAGAMENTO, rotuloForma, STATUS } from '../lib/calc/vendas.js'
import { linkMensagem, mensagemCobranca } from '../lib/cobranca.js'
import { dadosEmpresa } from '../lib/dados/servicos.js'
import { dataFmt, hojeISO, linkWhatsapp, moeda, numero, pctFmt } from '../lib/formato.js'
import Confirmar from '../components/Confirmar.jsx'
import { Acoes, Alternar, Botao, BotaoAcao, Campo, Card, Entrada, Etiqueta, Indicador, Modal, Numero, Pagina, Selecao, Tabela, Vazio } from '../components/ui.jsx'
import { FormCliente } from './Clientes.jsx'

const FILTROS = [
  { value: 'todas', rotulo: 'Todas' },
  { value: 'aberto', rotulo: 'A receber' },
  { value: 'vencido', rotulo: 'Vencidas' },
  { value: 'pago', rotulo: 'Pagas' },
]
const itemVazio = () => ({ produtoId: '', quantidade: '', unidade: 'pacote', precoUnitario: '' })
const novaVenda = () => ({ data: hojeISO(), clienteId: '', numero: '', itens: [itemVazio()], desconto: '', frete: '', observacao: '', pagamento: 'pago', forma: 'pix', vencimento: '' })

function EtiquetaStatus({ status }) {
  const s = STATUS[status]
  return s ? <Etiqueta cor={s.cor}>{s.rotulo}</Etiqueta> : null
}

/** Resumo curto dos produtos: "10 pct Caixa Redonda, 5 pct Oitavada". */
function resumoItens(v, produtos) {
  return v.itens.map((i) => `${numero(i.quantidade, 2)} ${i.unidade === 'un' ? 'un' : 'pct'} ${produtos[i.produtoId]?.nome || '—'}`).join(', ')
}

export default function Vendas() {
  const { state, executar } = useDados()
  const [filtro, setFiltro] = useState('todas')
  const [busca, setBusca] = useState('')
  const [verCanceladas, setVerCanceladas] = useState(false)
  const [form, setForm] = useState(null)
  const [detalhe, setDetalhe] = useState(null)
  const [receber, setReceber] = useState(null)
  const [cancelar, setCancelar] = useState(null)

  // Atalho "+ Venda" da barra inferior: abre o formulário (cada toque tem uma marca nova).
  const { state: navState } = useLocation()
  const [ultimoAtalho, setUltimoAtalho] = useState(null)
  if (navState?.novaVenda && navState.novaVenda !== ultimoAtalho) {
    setUltimoAtalho(navState.novaVenda)
    if (state.produtos.length) setForm({ ...novaVenda(), clienteId: navState.clienteId || '' })
  }

  const hoje = hojeISO()
  const fin = financeiroVendas(state, hoje)
  const lista = vendasAtivas(state, fin)
  const clientes = porId(state.clientes)
  const produtos = porId(state.produtos)
  const emp = dadosEmpresa(state)
  const linkCobranca = (v) => linkMensagem(clientes[v.clienteId]?.telefone, mensagemCobranca({ emp, venda: v, cliente: clientes[v.clienteId], saldo: v.saldo, hoje }))

  const mes = hoje.slice(0, 7)
  const vendidoMes = lista.filter((v) => v.data.startsWith(mes)).reduce((s, v) => s + v.valorTotal, 0)
  const aReceber = lista.reduce((s, v) => s + v.saldo, 0)
  const vencido = lista.filter((v) => v.status === 'vencido').reduce((s, v) => s + v.saldo, 0)

  const termo = busca.trim().toLowerCase()
  const canceladas = verCanceladas
    ? state.vendas
        .filter((v) => situacao(state, 'vendas', v.id) !== 'ativa')
        .map((v) => ({ ...v, itens: state.venda_itens.filter((i) => i.vendaId === v.id), ...fin[v.id], _apagado: true, _situacao: situacao(state, 'vendas', v.id) }))
    : []
  const linhas = [...lista, ...canceladas]
    .filter((v) => v._apagado || filtro === 'todas' || (filtro === 'aberto' ? v.saldo > 0.005 : filtro === 'vencido' ? v.status === 'vencido' : v.status === 'pago'))
    .filter((v) => !termo || (clientes[v.clienteId]?.nome || '').toLowerCase().includes(termo) || String(v.numero || '').toLowerCase().includes(termo))
    .sort((a, b) => `${b.data}${b.criadoEm}`.localeCompare(`${a.data}${a.criadoEm}`))

  function editar(v) {
    setDetalhe(null)
    setForm({
      corrigindo: v.id,
      motivo: '',
      data: v.data,
      clienteId: v.clienteId,
      numero: v.numero || '',
      itens: v.itens.map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade, unidade: i.unidade, precoUnitario: i.precoUnitario })),
      desconto: v.desconto || '',
      frete: v.frete || '',
      observacao: v.observacao || '',
      pagamento: v.status === 'pago' ? 'pago' : 'a_receber',
      forma: v.formaPagamento,
      vencimento: v.vencimento || '',
    })
  }

  // Cliente que compra sempre a mesma coisa: abre uma venda nova, de hoje, com os mesmos itens e preços.
  function repetir(v) {
    const itens = v.itens
      .filter((i) => produtos[i.produtoId] && !produtos[i.produtoId].excluidoEm && produtos[i.produtoId].ativo !== false)
      .map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade, unidade: i.unidade, precoUnitario: i.precoUnitario }))
    setDetalhe(null)
    setForm({ ...novaVenda(), clienteId: v.clienteId, itens: itens.length ? itens : [itemVazio()], frete: v.frete || '', forma: v.formaPagamento || 'pix' })
  }

  return (
    <Pagina
      titulo="Vendas"
      descricao="Quem comprou, o que comprou, quanto e como pagou. Cada venda baixa o estoque do produto e guarda o custo do dia, para o lucro ficar certo."
      acoes={
        <Botao onClick={() => setForm(novaVenda())} disabled={!state.produtos.length}>
          + Nova venda
        </Botao>
      }
    >
      {!state.produtos.length && <Vazio>Cadastre seus produtos antes de registrar vendas.</Vazio>}

      <div className="grade-indicadores grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <Indicador rotulo="Vendido no mês" valor={moeda(vendidoMes, 2)} detalhe={`${lista.filter((v) => v.data.startsWith(mes)).length} ${lista.filter((v) => v.data.startsWith(mes)).length === 1 ? 'venda' : 'vendas'}`} />
        <Indicador rotulo="A receber" valor={moeda(aReceber, 2)} cor={aReceber > 0 ? 'text-indigo-700' : 'text-slate-900'} detalhe={`${lista.filter((v) => v.saldo > 0.005).length} ${lista.filter((v) => v.saldo > 0.005).length === 1 ? 'venda' : 'vendas'} em aberto`} />
        <Indicador rotulo="Vencido" valor={moeda(vencido, 2)} cor={vencido > 0 ? 'text-red-600' : 'text-emerald-600'} detalhe={vencido > 0 ? 'cobrar clientes' : 'nada vencido'} />
      </div>

      <Card acoes={<Alternar rotulo="Mostrar canceladas" marcado={verCanceladas} aoMudar={setVerCanceladas} />}>
        <div className="mb-4 space-y-3">
          <Entrada type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por cliente ou nº do pedido…" aria-label="Buscar venda" />
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {FILTROS.map((f) => {
              const n = f.value === 'todas' ? lista.length : lista.filter((v) => (f.value === 'aberto' ? v.saldo > 0.005 : f.value === 'vencido' ? v.status === 'vencido' : v.status === 'pago')).length
              const ativo = filtro === f.value
              return (
                <button key={f.value} type="button" onClick={() => setFiltro(f.value)} className={`min-h-11 shrink-0 rounded-full border px-3.5 py-1.5 sm:min-h-0 text-sm font-medium ${ativo ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}>
                  {f.rotulo} <span className={ativo ? 'text-indigo-200' : 'text-slate-400'}>{n}</span>
                </button>
              )
            })}
          </div>
        </div>
        <Tabela
          linhas={linhas}
          aoClicar={(v) => setDetalhe(v.id)}
          vazio={lista.length ? 'Nenhuma venda com esse filtro.' : 'Nenhuma venda registrada ainda.'}
          colunas={[
            { titulo: 'Cliente', valor: (v) => <span className="font-medium">{clientes[v.clienteId]?.nome || '—'}</span> },
            { titulo: 'Data', valor: (v) => `${dataFmt(v.data)}${v.numero ? ` · nº ${v.numero}` : ''}` },
            { titulo: 'Produtos', classe: 'max-w-xs', valor: (v) => <span className="text-slate-600">{resumoItens(v, produtos)}</span> },
            { titulo: 'Total', direita: true, valor: (v) => <strong>{moeda(v.valorTotal, 2)}</strong> },
            {
              titulo: 'Pagamento',
              valor: (v) =>
                v._apagado ? (
                  <Etiqueta cor={v._situacao === 'corrigida' ? 'amarelo' : 'vermelho'}>{v._situacao === 'corrigida' ? 'Corrigida' : 'Cancelada'}</Etiqueta>
                ) : (
                  <span className="inline-block">
                    <EtiquetaStatus status={v.status} /> <span className="whitespace-nowrap text-xs text-slate-500">{rotuloForma(v.formaPagamento)}</span>
                    {v.saldo > 0.005 && v.status !== 'pago' && <span className="block text-xs text-slate-500">falta {moeda(v.saldo, 2)}{v.vencimento ? ` · vence ${dataFmt(v.vencimento)}` : ''}</span>}
                  </span>
                ),
            },
            {
              titulo: '',
              valor: (v) =>
                v._apagado ? null : (
                  <Acoes>
                    <Link to={`/documento/${v.id}`} className="inline-flex min-h-11 items-center rounded-md px-3 py-2 text-sm font-medium text-indigo-600 hover:bg-indigo-50 sm:min-h-0 sm:px-2 sm:py-1 sm:text-xs">
                      Pedido / PDF
                    </Link>
                    {v.saldo > 0.005 && (
                      <a href={linkCobranca(v)} target="_blank" rel="noreferrer" className={`inline-flex min-h-11 items-center rounded-md px-3 py-2 text-sm font-medium sm:min-h-0 sm:px-2 sm:py-1 sm:text-xs ${v.status === 'vencido' ? 'text-red-700 hover:bg-red-50' : 'text-emerald-700 hover:bg-emerald-50'}`} title="Abrir o WhatsApp do cliente com a cobrança e o Pix">
                        Cobrar
                      </a>
                    )}
                    {v.saldo > 0.005 && <BotaoAcao onClick={() => setReceber({ vendaId: v.id, data: hoje, valor: Number(v.saldo.toFixed(2)), forma: v.formaPagamento, observacao: '' })}>Receber</BotaoAcao>}
                    <BotaoAcao cor="neutro" onClick={() => repetir(v)} title="Nova venda de hoje com os mesmos itens">
                      Repetir
                    </BotaoAcao>
                    <BotaoAcao cor="neutro" onClick={() => editar(v)}>
                      Editar
                    </BotaoAcao>
                    <BotaoAcao cor="perigo" onClick={() => setCancelar(v)}>
                      Cancelar
                    </BotaoAcao>
                  </Acoes>
                ),
            },
          ]}
        />
      </Card>
      <p className="text-sm text-slate-500">
        Totais por produto, semana, mês e ano em <Link className="text-indigo-600 underline" to="/vendas/relatorio">Relatório de vendas</Link>.
      </p>

      {form && <FormVenda inicial={form} aoFechar={() => setForm(null)} />}
      {detalhe && <DetalheVenda vendaId={detalhe} aoFechar={() => setDetalhe(null)} aoEditar={editar} aoReceber={setReceber} />}
      {receber && <FormRecebimento inicial={receber} aoFechar={() => setReceber(null)} />}
      <Confirmar
        aberto={!!cancelar}
        titulo={`Cancelar a venda para ${clientes[cancelar?.clienteId]?.nome || ''}?`}
        mensagem="Os pacotes voltam para o estoque e a venda sai dos relatórios. Ela continua guardada no histórico com o motivo."
        rotuloBotao="Cancelar venda"
        pedirMotivo
        aoConfirmar={(motivo) => executar((db, st) => cancelarVenda(db, st, cancelar.id, motivo), 'Venda cancelada. Estoque devolvido.')}
        aoFechar={() => setCancelar(null)}
      />
    </Pagina>
  )
}

// ---------------------------------------------------------------- Nova venda

function FormVenda({ inicial, aoFechar }) {
  const { state, executar } = useDados()
  const [v, setV] = useState(inicial)
  const [novoCliente, setNovoCliente] = useState(null)
  const produtos = porId(state.produtos)
  const custos = custosVigentes(state)
  const estoque = saldoProdutos(state)
  const clientesOpc = state.clientes.filter((c) => (!c.excluidoEm && c.ativo !== false) || c.id === v.clienteId).sort((a, b) => a.nome.localeCompare(b.nome))
  const produtosOpc = ativos(state.produtos)

  const setItem = (i, campos) => setV((atual) => ({ ...atual, itens: atual.itens.map((it, j) => (j === i ? { ...it, ...campos } : it)) }))
  const upp = (produtoId) => Number(fichaAtual(state, produtoId)?.unidadesPorPacote) || null
  const precoSugerido = (produtoId, unidade) => {
    const p = precoPadraoPacote(state, produtos[produtoId])
    if (p === null) return ''
    return unidade === 'un' && upp(produtoId) ? Number((p / upp(produtoId)).toFixed(4)) : p
  }

  // Cálculo ao vivo
  const linhas = v.itens.map((it) => {
    const q = Number(it.quantidade) || 0
    const u = upp(it.produtoId)
    const pacotes = it.unidade === 'un' ? (u ? q / u : 0) : q
    const subtotal = q * (Number(it.precoUnitario) || 0)
    const custoPct = it.produtoId ? resultadoProduto(state, produtos[it.produtoId], custos).resultado?.custoReal ?? null : null
    return { pacotes, subtotal, custo: custoPct !== null ? custoPct * pacotes : null, u }
  })
  const valorProdutos = linhas.reduce((s, l) => s + l.subtotal, 0)
  const desconto = Number(v.desconto) || 0
  const frete = Number(v.frete) || 0
  const total = valorProdutos - desconto + frete
  const custoTotal = linhas.reduce((s, l) => s + (l.custo || 0), 0)
  const semCusto = v.itens.some((it, i) => it.produtoId && linhas[i].custo === null)
  const lucro = valorProdutos - desconto - custoTotal

  async function salvar() {
    if (v.corrigindo) await executar((db, st) => corrigirVenda(db, st, v.corrigindo, v, v.motivo), 'Venda corrigida.')
    else await executar((db, st) => registrarVenda(db, st, v), v.pagamento === 'pago' ? 'Venda registrada e paga.' : 'Venda registrada. Valor ficou a receber.')
    aoFechar()
  }

  async function criarCliente() {
    const id = await executar((db) => salvarCliente(db, novoCliente), 'Cliente cadastrado.')
    setV((atual) => ({ ...atual, clienteId: id }))
    setNovoCliente(null)
  }

  if (novoCliente) {
    return (
      <Modal titulo="Novo cliente" aberto aoFechar={() => setNovoCliente(null)}>
        <FormCliente form={novoCliente} setForm={setNovoCliente} aoSalvar={criarCliente} aoCancelar={() => setNovoCliente(null)} />
      </Modal>
    )
  }

  return (
    <Modal titulo={v.corrigindo ? 'Editar venda' : 'Nova venda'} aberto aoFechar={aoFechar} largo>
      <div className="space-y-5">
        {/* Cliente */}
        <div className="grid grid-cols-1 min-w-0 gap-4 sm:grid-cols-4">
          <Campo rotulo="Cliente *" className="sm:col-span-2">
            <div className="flex gap-2">
              <Selecao className="flex-1" opcoes={clientesOpc.map((c) => ({ value: c.id, label: c.cidade ? `${c.nome} · ${c.cidade}` : c.nome }))} value={v.clienteId} onChange={(e) => setV({ ...v, clienteId: e.target.value })} />
              <Botao variante="secundario" onClick={() => setNovoCliente({ nome: '', documento: '', telefone: '', cidade: '', endereco: '', observacoes: '', ativo: true })}>
                + Novo
              </Botao>
            </div>
          </Campo>
          <Campo rotulo="Data *">
            <Entrada type="date" value={v.data} onChange={(e) => setV({ ...v, data: e.target.value })} />
          </Campo>
          <Campo rotulo="Nº do pedido / nota" ajuda="Deixe em branco para o sistema numerar sozinho.">
            <Entrada value={v.numero} onChange={(e) => setV({ ...v, numero: e.target.value })} placeholder="Automático" />
          </Campo>
        </div>

        {/* Produtos */}
        <div className="space-y-3">
          <p className="text-sm font-semibold text-slate-800">O que o cliente comprou</p>
          {v.itens.map((it, i) => {
            const l = linhas[i]
            const est = it.produtoId ? estoque[it.produtoId] || 0 : null
            return (
              <div key={i} className="grid grid-cols-1 min-w-0 items-end gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12">
                <Campo rotulo={`Produto ${v.itens.length > 1 ? i + 1 : ''}`} className="sm:col-span-4">
                  <Selecao
                    opcoes={produtosOpc.map((p) => ({ value: p.id, label: p.nome }))}
                    value={it.produtoId}
                    onChange={(e) => {
                      const pid = e.target.value
                      setItem(i, { produtoId: pid, unidade: 'pacote', precoUnitario: it.precoUnitario === '' || !it.produtoId ? precoSugerido(pid, 'pacote') : it.precoUnitario })
                    }}
                  />
                </Campo>
                <Campo rotulo="Quantidade" className="sm:col-span-2">
                  <Numero value={it.quantidade} onChange={(q) => setItem(i, { quantidade: q })} placeholder="0" />
                </Campo>
                <Campo rotulo="Vendido em" className="sm:col-span-2">
                  <Selecao
                    vazio={null}
                    opcoes={[{ value: 'pacote', label: 'pacotes' }, ...(l.u ? [{ value: 'un', label: `unidades (${l.u}/pct)` }] : [])]}
                    value={it.unidade}
                    onChange={(e) => setItem(i, { unidade: e.target.value, precoUnitario: precoSugerido(it.produtoId, e.target.value) })}
                  />
                </Campo>
                <Campo rotulo={`Preço por ${it.unidade === 'un' ? 'unidade' : 'pacote'} (R$)`} className="sm:col-span-2">
                  <Numero value={it.precoUnitario} onChange={(p) => setItem(i, { precoUnitario: p })} placeholder="0,00" />
                </Campo>
                <div className="flex items-end justify-between gap-2 sm:col-span-2">
                  <div className="text-sm">
                    <span className="block text-xs text-slate-500">Subtotal</span>
                    <strong className="tabular-nums">{moeda(l.subtotal, 2)}</strong>
                  </div>
                  {v.itens.length > 1 && (
                    <button type="button" className="flex h-11 w-11 items-center justify-center rounded-lg text-xl text-slate-400 hover:bg-red-50 hover:text-red-600 sm:h-9 sm:w-9" onClick={() => setV({ ...v, itens: v.itens.filter((_, j) => j !== i) })} aria-label="Remover produto">
                      ×
                    </button>
                  )}
                </div>
                {it.produtoId && (
                  <p className="text-xs text-slate-500 sm:col-span-12">
                    {it.unidade === 'un' && l.u ? `= ${numero(l.pacotes, 2)} pacotes · ` : l.u && l.pacotes ? `= ${numero(l.pacotes * l.u, 0)} unidades · ` : ''}
                    Estoque: {numero(est, 1)} pct
                    {est - l.pacotes < 0 && !v.corrigindo && <span className="text-amber-700"> · vai ficar negativo (registre a produção em Produção)</span>}
                  </p>
                )}
              </div>
            )
          })}
          <Botao variante="secundario" onClick={() => setV({ ...v, itens: [...v.itens, itemVazio()] })}>
            + Adicionar outro produto
          </Botao>
        </div>

        {/* Valores e pagamento */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Campo rotulo="Desconto (R$)">
                <Numero value={v.desconto} onChange={(x) => setV({ ...v, desconto: x })} placeholder="0,00" />
              </Campo>
              <Campo rotulo="Frete cobrado (R$)" ajuda="Somado ao total">
                <Numero value={v.frete} onChange={(x) => setV({ ...v, frete: x })} placeholder="0,00" />
              </Campo>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Pagamento</p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  ['pago', 'Já pagou'],
                  ['a_receber', 'Vai pagar depois'],
                ].map(([valor, rotulo]) => (
                  <button
                    key={valor}
                    type="button"
                    onClick={() => setV({ ...v, pagamento: valor })}
                    className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-medium ${v.pagamento === valor ? (valor === 'pago' ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-indigo-600 bg-indigo-50 text-indigo-800') : 'border-slate-300 bg-white text-slate-600'}`}
                  >
                    {rotulo}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Campo rotulo={v.pagamento === 'pago' ? 'Como pagou' : 'Como vai pagar'}>
                <Selecao vazio={null} opcoes={FORMAS_PAGAMENTO} value={v.forma} onChange={(e) => setV({ ...v, forma: e.target.value })} />
              </Campo>
              {v.pagamento === 'a_receber' && (
                <Campo rotulo="Vencimento" ajuda="Opcional. Depois do vencimento a venda aparece como Vencida.">
                  <Entrada type="date" value={v.vencimento} onChange={(e) => setV({ ...v, vencimento: e.target.value })} />
                </Campo>
              )}
            </div>
            <Campo rotulo="Observação">
              <Entrada value={v.observacao} onChange={(e) => setV({ ...v, observacao: e.target.value })} placeholder="Opcional" />
            </Campo>
            {v.corrigindo && (
              <Campo rotulo="Motivo da correção *" ajuda="A versão anterior fica guardada no histórico. Pagamentos lançados pelo botão Receber são mantidos.">
                <Entrada value={v.motivo} onChange={(e) => setV({ ...v, motivo: e.target.value })} placeholder="Ex.: quantidade errada" />
              </Campo>
            )}
          </div>

          <div className="h-fit space-y-1 rounded-xl bg-slate-50 p-4 text-sm">
            <p className="mb-2 text-xs font-semibold uppercase text-indigo-600">Resumo</p>
            <div className="flex justify-between text-slate-600">
              <span>Produtos</span>
              <span className="tabular-nums">{moeda(valorProdutos, 2)}</span>
            </div>
            {desconto > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>− Desconto</span>
                <span className="tabular-nums">{moeda(desconto, 2)}</span>
              </div>
            )}
            {frete > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>+ Frete</span>
                <span className="tabular-nums">{moeda(frete, 2)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
              <span>Total</span>
              <span className="tabular-nums">{moeda(total, 2)}</span>
            </div>
            <div className="mt-3 border-t border-slate-200 pt-2 text-slate-600">
              <div className="flex justify-between">
                <span>Custo dos produtos</span>
                <span className="tabular-nums">{moeda(custoTotal, 2)}</span>
              </div>
              <div className={`flex justify-between font-semibold ${lucro < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                <span>Lucro bruto</span>
                <span className="tabular-nums">
                  {moeda(lucro, 2)} {valorProdutos - desconto > 0 && <span className="text-xs font-normal">({pctFmt((lucro / (valorProdutos - desconto)) * 100)})</span>}
                </span>
              </div>
              {semCusto && <p className="mt-1 text-xs text-amber-700">Algum produto está sem custo cadastrado (Produtos ou ficha técnica): o lucro está maior que o real.</p>}
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Botao variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao onClick={salvar} disabled={v.corrigindo && !v.motivo?.trim()}>
            {v.corrigindo ? 'Salvar correção' : `Registrar venda · ${moeda(total, 2)}`}
          </Botao>
        </div>
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------ Detalhe da venda

function DetalheVenda({ vendaId, aoFechar, aoEditar, aoReceber }) {
  const { state, executar } = useDados()
  const [cancelarRec, setCancelarRec] = useState(null)
  const fin = financeiroVendas(state)
  const ativa = vendasAtivas(state, fin).find((x) => x.id === vendaId)
  const bruta = state.vendas.find((x) => x.id === vendaId)
  if (!bruta) return null
  const v = ativa || { ...bruta, itens: state.venda_itens.filter((i) => i.vendaId === vendaId), ...fin[vendaId] }
  const cliente = state.clientes.find((c) => c.id === v.clienteId)
  const produtos = porId(state.produtos)
  const sit = situacao(state, 'vendas', vendaId)
  const wa = linkWhatsapp(cliente?.telefone)
  const lucro = v.valorProdutos - v.desconto - v.custoTotal

  return (
    <Modal titulo={`Venda · ${cliente?.nome || ''}`} aberto aoFechar={aoFechar} largo>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <span>{dataFmt(v.data)}</span>
          {v.numero && <span>· nº {v.numero}</span>}
          {sit === 'ativa' ? <EtiquetaStatus status={v.status} /> : <Etiqueta cor="vermelho">{sit === 'corrigida' ? 'Corrigida' : 'Cancelada'}</Etiqueta>}
          {v.vencimento && v.status !== 'pago' && <span>· vence {dataFmt(v.vencimento)}</span>}
          {wa && (
            <a href={wa} target="_blank" rel="noreferrer" className="font-medium text-emerald-700 underline">
              WhatsApp do cliente
            </a>
          )}
        </div>

        <Tabela
          linhas={v.itens}
          colunas={[
            { titulo: 'Produto', valor: (i) => produtos[i.produtoId]?.nome || '—' },
            { titulo: 'Quantidade', direita: true, valor: (i) => `${numero(i.quantidade, 2)} ${i.unidade === 'un' ? 'un' : 'pct'}${i.unidade === 'un' ? ` (${numero(i.quantidadePacotes, 2)} pct)` : i.unidadesPorPacote ? ` (${numero(i.quantidadePacotes * i.unidadesPorPacote, 0)} un)` : ''}` },
            { titulo: 'Preço', direita: true, valor: (i) => `${moeda(i.precoUnitario, 2)}/${i.unidade === 'un' ? 'un' : 'pct'}` },
            { titulo: 'Subtotal', direita: true, valor: (i) => moeda(i.valorTotal, 2) },
            { titulo: 'Custo', direita: true, valor: (i) => moeda(i.custoTotal, 2) },
          ]}
        />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-1 rounded-xl bg-slate-50 p-4 text-sm">
            <div className="flex justify-between">
              <span>Produtos</span>
              <span>{moeda(v.valorProdutos, 2)}</span>
            </div>
            {v.desconto > 0 && (
              <div className="flex justify-between">
                <span>− Desconto</span>
                <span>{moeda(v.desconto, 2)}</span>
              </div>
            )}
            {v.frete > 0 && (
              <div className="flex justify-between">
                <span>+ Frete</span>
                <span>{moeda(v.frete, 2)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-1 font-bold">
              <span>Total</span>
              <span>{moeda(v.valorTotal, 2)}</span>
            </div>
            <div className={`flex justify-between ${lucro < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
              <span>Lucro bruto</span>
              <span>{moeda(lucro, 2)}</span>
            </div>
            {v.observacao && <p className="pt-2 text-slate-600">Obs.: {v.observacao}</p>}
          </div>

          <div className="rounded-xl border border-slate-200 p-4 text-sm">
            <div className="mb-2 flex items-center justify-between">
              <p className="font-semibold text-slate-800">Pagamentos</p>
              <span className="text-slate-600">
                recebido {moeda(v.recebido || 0, 2)} · falta <strong className={v.saldo > 0.005 ? 'text-indigo-700' : ''}>{moeda(v.saldo || 0, 2)}</strong>
              </span>
            </div>
            {(v.recebimentos || []).length ? (
              <ul className="divide-y divide-slate-100">
                {v.recebimentos.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      {dataFmt(r.data)} · {rotuloForma(r.forma)}
                      {r.observacao && <span className="block text-xs text-slate-400">{r.observacao}</span>}
                    </span>
                    <span className="flex items-center gap-2">
                      <strong className="tabular-nums">{moeda(r.valor, 2)}</strong>
                      {sit === 'ativa' && (
                        <BotaoAcao cor="perigo" onClick={() => setCancelarRec(r)}>
                          Cancelar
                        </BotaoAcao>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500">Nenhum pagamento recebido ainda.</p>
            )}
            {sit === 'ativa' && v.saldo > 0.005 && (
              <Botao className="mt-3 w-full" onClick={() => aoReceber({ vendaId: v.id, data: hojeISO(), valor: Number(v.saldo.toFixed(2)), forma: v.formaPagamento, observacao: '' })}>
                Registrar pagamento recebido
              </Botao>
            )}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {sit === 'ativa' && (
            <Botao variante="secundario" onClick={() => aoEditar(v)}>
              Editar venda
            </Botao>
          )}
          <Link to={`/documento/${v.id}`} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700 sm:min-h-9">
            Pedido com Pix (PDF / WhatsApp)
          </Link>
        </div>
      </div>
      <Confirmar
        aberto={!!cancelarRec}
        titulo="Cancelar este pagamento?"
        mensagem={`${moeda(cancelarRec?.valor, 2)} em ${dataFmt(cancelarRec?.data)} (${rotuloForma(cancelarRec?.forma)}). O valor volta a ficar em aberto.`}
        rotuloBotao="Cancelar pagamento"
        pedirMotivo
        aoConfirmar={(motivo) => executar((db, st) => cancelarRecebimento(db, st, cancelarRec.id, motivo), 'Pagamento cancelado.')}
        aoFechar={() => setCancelarRec(null)}
      />
    </Modal>
  )
}

// ------------------------------------------------------------- Recebimento

function FormRecebimento({ inicial, aoFechar }) {
  const { state, executar } = useDados()
  const [r, setR] = useState(inicial)
  const venda = state.vendas.find((v) => v.id === r.vendaId)
  const cliente = state.clientes.find((c) => c.id === venda?.clienteId)

  async function salvar() {
    await executar((db, st) => registrarRecebimento(db, st, r), 'Pagamento registrado.')
    aoFechar()
  }

  return (
    <Modal titulo={`Receber de ${cliente?.nome || ''}`} aberto aoFechar={aoFechar}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo rotulo="Valor recebido (R$)" ajuda={`Em aberto: ${moeda(inicial.valor, 2)}`}>
          <Numero value={r.valor} onChange={(x) => setR({ ...r, valor: x })} />
        </Campo>
        <Campo rotulo="Data">
          <Entrada type="date" value={r.data} onChange={(e) => setR({ ...r, data: e.target.value })} />
        </Campo>
        <div className="sm:col-span-2" role="group" aria-label="Forma de pagamento">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">Forma de pagamento</span>
          <div className="flex flex-wrap gap-2">
            {FORMAS_PAGAMENTO.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setR({ ...r, forma: f.value })}
                className={`min-h-10 rounded-full border px-3 py-1.5 text-sm ${r.forma === f.value ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <Campo rotulo="Observação" className="sm:col-span-2">
          <Entrada value={r.observacao} onChange={(e) => setR({ ...r, observacao: e.target.value })} placeholder="Opcional" />
        </Campo>
        <div className="flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row sm:justify-end">
          <Botao variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao onClick={salvar}>Confirmar recebimento</Botao>
        </div>
      </div>
    </Modal>
  )
}
