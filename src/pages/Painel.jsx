import { Link } from 'react-router-dom'
import { useDados } from '../lib/dados/contexto.jsx'
import { alertas as calcAlertas, comprasSuspeitas, estornados, porId, saldoMaterias, vendasAtivas } from '../lib/dados/derivados.js'
import { carregarExemplo } from '../lib/dados/exemplo.js'
import { dataFmt, hojeISO, moeda, numero, unidadeFmt } from '../lib/formato.js'
import { Botao, Card, Indicador, Pagina } from '../components/ui.jsx'
import { CartaoAlerta } from './Alertas.jsx'
import { linkMensagem, mensagemCobranca } from '../lib/cobranca.js'
import { dadosEmpresa } from '../lib/dados/servicos.js'

const mesAtual = () => hojeISO().slice(0, 7)
const NOMES_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export default function Painel() {
  const { state, executar, modo } = useDados()
  const est = estornados(state)
  const mes = mesAtual()
  const lista = calcAlertas(state).filter((a) => a.nivel)
  const saldos = saldoMaterias(state)
  // Só matérias-primas em uso (arquivadas e excluídas não entram no alerta).
  const baixo = state.materias_primas.filter((m) => !m.excluidoEm && m.ativo !== false && m.estoqueMinimo && (saldos[m.id] || 0) < m.estoqueMinimo)
  const suspeitas = comprasSuspeitas(state)
  const vendas = vendasAtivas(state)
  const vendasMes = vendas.filter((v) => v.data.startsWith(mes))
  const lucroMes = vendasMes.reduce((s, v) => s + v.valorProdutos - v.desconto - v.custoTotal, 0)
  const aReceber = vendas.reduce((s, v) => s + v.saldo, 0)
  const vencidas = vendas.filter((v) => v.status === 'vencido').sort((a, b) => a.vencimento.localeCompare(b.vencimento))
  const vencido = vencidas.reduce((s, v) => s + v.saldo, 0)
  const clientes = porId(state.clientes)
  const emp = dadosEmpresa(state)
  const hoje = hojeISO()
  const diasAtraso = (d) => Math.round((Date.parse(hoje) - Date.parse(d)) / 86400000)

  // Últimos 6 meses (faturamento e lucro bruto) e comparação com o mês anterior.
  const meses = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 - (5 - i), 1)
    const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const vs = vendas.filter((v) => v.data.startsWith(chave))
    const receita = vs.reduce((s, v) => s + v.valorTotal, 0)
    const lucro = vs.reduce((s, v) => s + v.valorProdutos - v.desconto - v.custoTotal, 0)
    return { chave, rotulo: NOMES_MES[d.getMonth()], receita, lucro }
  })
  const maiorMes = Math.max(1, ...meses.map((m) => m.receita))
  const receitaMes = meses[5].receita
  // Compara com o mesmo pedaço do mês passado (do dia 1 até o dia de hoje), para não assustar no começo do mês.
  const diaHoje = hojeISO().slice(8, 10)
  const receitaAnterior = vendas.filter((v) => v.data.startsWith(meses[4].chave) && v.data.slice(8, 10) <= diaHoje).reduce((s, v) => s + v.valorTotal, 0)
  const variacao = receitaAnterior > 0 ? ((receitaMes - receitaAnterior) / receitaAnterior) * 100 : null

  const comprasMes = state.compras.filter((c) => c.data.startsWith(mes) && !est.has(`compras:${c.id}`))
  const prodMes = state.producoes.filter((p) => p.data.startsWith(mes) && !est.has(`producoes:${p.id}`))
  const perdasMes = state.perdas.filter((x) => x.data.startsWith(mes) && !est.has(`perdas:${x.id}`))

  const vazio = !state.produtos.length && !state.materias_primas.length && !state.fornecedores.length
  const passos = [
    ['Cadastre fornecedores', '/fornecedores', state.fornecedores.length > 0],
    ['Cadastre as matérias-primas (papel com medidas e gramatura)', '/materias', state.materias_primas.length > 0],
    ['Registre as compras / notas fiscais', '/compras', state.compras.length > 0],
    ['Cadastre os produtos', '/produtos', state.produtos.length > 0],
    ['Monte a ficha técnica de cada produto', '/fichas', state.fichas_tecnicas.length > 0],
    ['Defina os preços de venda', '/precos', state.precos_produto.length > 0],
    ['Registre a produção', '/producao', state.producoes.length > 0],
  ]
  const pendentes = passos.filter((p) => !p[2])

  return (
    <Pagina titulo="Painel" descricao="Resumo da fábrica e alertas de margem.">
      {vazio && modo === 'local' && (
        <Card>
          <p className="text-sm text-slate-600">O sistema está vazio. Para conhecer as telas, você pode carregar dados de exemplo (fictícios) neste navegador.</p>
          <Botao className="mt-3" variante="secundario" onClick={() => executar((db) => carregarExemplo(db), 'Dados de exemplo carregados.')}>
            Carregar dados de exemplo
          </Botao>
          <p className="mt-2 text-xs text-slate-500">Para apagar depois: Rastreabilidade → Apagar todos os dados.</p>
        </Card>
      )}

      {(vendas.length > 0 || state.clientes.length > 0) && (
        <div className="grade-indicadores grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          <Indicador
            rotulo="Vendas no mês"
            valor={moeda(receitaMes, 2)}
            detalhe={`${vendasMes.length} ${vendasMes.length === 1 ? 'venda' : 'vendas'}${variacao === null ? '' : ` · ${variacao >= 0 ? '+' : ''}${numero(variacao, 0)}% vs mesmo período do mês passado`}`}
          />
          <Indicador rotulo="Lucro bruto no mês" valor={moeda(lucroMes, 2)} cor={lucroMes < 0 ? 'text-red-600' : 'text-emerald-700'} detalhe="vendas − custo dos produtos" />
          <Indicador rotulo="A receber" valor={moeda(aReceber, 2)} cor={vencido > 0 ? 'text-red-600' : aReceber > 0 ? 'text-indigo-700' : 'text-slate-900'} detalhe={vencido > 0 ? `${moeda(vencido, 2)} vencido` : 'nada vencido'} />
        </div>
      )}

      {vendas.length > 0 && (
        <Card titulo="Vendas dos últimos 6 meses">
          <div className="flex h-40 items-end gap-2 sm:gap-4" role="img" aria-label={`Faturamento: ${meses.map((m) => `${m.rotulo} ${moeda(m.receita, 0)}`).join(', ')}`}>
            {meses.map((m, i) => (
              <div key={m.chave} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[11px] font-medium tabular-nums text-slate-600">{m.receita ? moeda(m.receita, 0).replace('R$', '').trim() : ''}</span>
                <div className="flex w-full flex-1 items-end justify-center">
                  <div className={`w-full max-w-12 rounded-t-md ${i === 5 ? 'bg-indigo-600' : 'bg-indigo-200'}`} style={{ height: `${Math.max(2, (m.receita / maiorMes) * 100)}%` }} />
                </div>
                <span className={`text-xs ${i === 5 ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>{m.rotulo}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Lucro bruto no período: <strong className="text-emerald-700">{moeda(meses.reduce((s, m) => s + m.lucro, 0), 2)}</strong> · detalhes em{' '}
            <Link to="/vendas/relatorio" className="text-indigo-600 underline">Relatório de vendas</Link>
          </p>
        </Card>
      )}

      <div className="grade-indicadores grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Indicador rotulo="Compras no mês" valor={moeda(comprasMes.reduce((s, c) => s + c.valorTotal, 0), 2)} detalhe={`${comprasMes.length} ${comprasMes.length === 1 ? 'nota' : 'notas'}`} />
        <Indicador rotulo="Produção no mês" valor={`${numero(prodMes.reduce((s, p) => s + p.pacotesBons, 0))} pct`} detalhe={`custo ${moeda(prodMes.reduce((s, p) => s + p.custoTotal, 0), 2)}`} />
        <Indicador rotulo="Perdas no mês" valor={moeda(perdasMes.reduce((s, x) => s + (x.custoTotal || 0), 0), 2)} cor="text-red-600" />
        <Indicador rotulo="Alertas de margem" valor={lista.length} cor={lista.length ? 'text-red-600' : 'text-emerald-600'} detalhe={lista.length ? 'revisar preços' : 'tudo dentro da meta'} />
      </div>

      {pendentes.length > 0 && !vazio && (
        <Card titulo="Próximos passos da configuração">
          <ol className="space-y-1 text-sm">
            {passos.map(([t, l, ok], i) => (
              <li key={t} className={ok ? 'text-slate-400 line-through' : ''}>
                {i + 1}. <Link to={l} className={ok ? '' : 'text-indigo-600 underline'}>{t}</Link>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {vencidas.length > 0 && (
        <Card titulo={`Cobrar hoje · ${moeda(vencido, 2)} vencido`}>
          <ul className="divide-y divide-slate-100 text-sm">
            {vencidas.slice(0, 6).map((v) => {
              const cli = clientes[v.clienteId]
              const dias = diasAtraso(v.vencimento)
              return (
                <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="min-w-0">
                    <strong className="text-slate-900">{cli?.nome || '—'}</strong>
                    <span className="block text-xs text-red-600">
                      {moeda(v.saldo, 2)} · venceu {dataFmt(v.vencimento)} ({dias} {dias === 1 ? 'dia' : 'dias'})
                    </span>
                  </span>
                  <a
                    href={linkMensagem(cli?.telefone, mensagemCobranca({ emp, venda: v, cliente: cli, saldo: v.saldo, hoje }))}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700 sm:min-h-9"
                  >
                    Cobrar no WhatsApp
                  </a>
                </li>
              )
            })}
          </ul>
          {vencidas.length > 6 && (
            <Link to="/vendas" className="mt-2 inline-block text-sm text-indigo-600 underline">
              Ver todas as {vencidas.length} vencidas
            </Link>
          )}
        </Card>
      )}

      {suspeitas.length > 0 && (
        <Card titulo="Conferir lançamentos">
          <ul className="space-y-3 text-sm">
            {suspeitas.map(({ materia, item, origem }) => (
              <li key={materia.id} className="rounded-lg border border-red-100 bg-red-50 p-3 text-red-900">
                <strong>{materia.nome}</strong>: a compra de {dataFmt(origem.data)} entrou como {numero(item.quantidade, 2)} {unidadeFmt(materia.unidadeBase)} soltas a {moeda(item.custoUnitarioBase, 2)} cada, mas
                esse insumo vem em pacote com {numero(materia.unidadesPorPacote)}. Se eram pacotes, o custo está errado em todos os produtos que o usam.{' '}
                <Link to="/compras" className="font-medium underline">
                  Corrigir em Compras e notas
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {lista.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-semibold text-slate-800">Alertas de reajuste</h2>
          {lista.map((a) => (
            <CartaoAlerta key={a.produto.id} a={a} />
          ))}
        </div>
      )}

      {baixo.length > 0 && (
        <Card titulo="Estoque abaixo do mínimo">
          <ul className="space-y-1 text-sm">
            {baixo.map((m) => (
              <li key={m.id} className="flex justify-between gap-3">
                <span className="min-w-0">{m.nome}</span>
                <span className="shrink-0 text-right text-red-600">
                  {numero(saldos[m.id] || 0, 1)} / mín. {numero(m.estoqueMinimo)} {unidadeFmt(m.unidadeBase)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Pagina>
  )
}
