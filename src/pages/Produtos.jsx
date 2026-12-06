import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDados } from '../lib/dados/contexto.jsx'
import { salvarProduto } from '../lib/dados/servicos.js'
import { custosVigentes, fichaAtual, resultadoProduto, saldoProdutos } from '../lib/dados/derivados.js'
import { resultadoVenda } from '../lib/calc/precificacao.js'
import { moeda, numero, pctFmt } from '../lib/formato.js'
import AcoesCadastro from '../components/AcoesCadastro.jsx'
import { Alternar, Botao, Campo, Card, Entrada, Etiqueta, Modal, Numero, Pagina, Tabela } from '../components/ui.jsx'

const NOVO = {
  nome: '',
  codigo: '',
  categoria: 'caixas',
  custoBase: '',
  custosAdicionais: [],
  precoVenda: '',
  impostosPct: '',
  despesasVarPct: '',
  fretePorPacote: '',
  margemMinimaPct: 30,
  margemCriticaPct: 15,
  margemAlvoPct: 35,
  revenda: false,
  ativo: true,
}

const paraForm = (p) => ({
  ...NOVO,
  ...p,
  custoBase: p.custoBase ?? '',
  precoVenda: p.precoVenda ?? '',
  custosAdicionais: (p.custosAdicionais || []).map((a) => ({ ...a })),
})

/** Cor da margem conforme os limites do produto. */
function corMargem(margem, produto) {
  if (margem === null || margem === undefined) return 'text-slate-400'
  if (margem < 0) return 'text-red-600'
  if (produto.margemCriticaPct !== null && produto.margemCriticaPct !== '' && margem < Number(produto.margemCriticaPct)) return 'text-orange-600'
  if (produto.margemMinimaPct !== null && produto.margemMinimaPct !== '' && margem < Number(produto.margemMinimaPct)) return 'text-amber-600'
  return 'text-emerald-600'
}

function Item({ rotulo, valor, detalhe, cor = 'text-slate-900' }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{rotulo}</p>
      <p className={`mt-0.5 text-lg font-semibold ${cor}`}>{valor}</p>
      {detalhe && <p className="text-xs text-slate-400">{detalhe}</p>}
    </div>
  )
}

function LinhaConta({ rotulo, valor, forte, negativo }) {
  return (
    <div className={`flex justify-between py-1 text-sm ${forte ? 'border-t border-slate-200 font-semibold text-slate-900' : 'text-slate-600'}`}>
      <span>{rotulo}</span>
      <span className={negativo ? 'text-red-600' : ''}>{valor}</span>
    </div>
  )
}

export default function Produtos() {
  const { state, executar } = useDados()
  const [form, setForm] = useState(null)
  const [verArquivados, setVerArquivados] = useState(false)
  const custos = custosVigentes(state)
  const estoque = saldoProdutos(state)

  async function salvar() {
    await executar((db) => salvarProduto(db, form), 'Produto salvo.')
    setForm(null)
  }

  // ----- custos adicionais (plástico, tinta…)
  const mudarAdicional = (i, campo, valor) =>
    setForm({ ...form, custosAdicionais: form.custosAdicionais.map((a, j) => (j === i ? { ...a, [campo]: valor } : a)) })
  const addAdicional = () => setForm({ ...form, custosAdicionais: [...form.custosAdicionais, { descricao: '', valor: '' }] })
  const tirarAdicional = (i) => setForm({ ...form, custosAdicionais: form.custosAdicionais.filter((_, j) => j !== i) })

  // ----- cálculo ao vivo dentro do formulário
  const custoFicha = form?.id ? resultadoProduto(state, form, custos).custoFicha : null
  const usaFicha = form && !(Number(form.custoBase) > 0) && custoFicha !== null
  const calc = form
    ? resultadoVenda({
        custoBase: Number(form.custoBase) > 0 ? form.custoBase : custoFicha || 0,
        adicionais: form.custosAdicionais,
        preco: form.precoVenda,
        impostosPct: form.impostosPct,
        despesasVarPct: form.despesasVarPct,
        fretePorPacote: form.fretePorPacote,
        margemAlvoPct: form.margemAlvoPct,
      })
    : null
  const temPreco = form && Number(form.precoVenda) > 0
  const temDeducoes = calc && (calc.impostos > 0 || calc.despesas > 0)

  return (
    <Pagina
      titulo="Produtos"
      descricao="Produtos fabricados, quanto custam, por quanto você vende e quanto sobra de lucro (valores por pacote)."
      acoes={<Botao onClick={() => setForm(NOVO)}>+ Novo produto</Botao>}
    >
      <Card acoes={<Alternar rotulo="Mostrar produtos arquivados" marcado={verArquivados} aoMudar={setVerArquivados} />}>
        <Tabela
          linhas={[...state.produtos].filter((x) => !x.excluidoEm && (verArquivados || x.ativo !== false)).sort((a, b) => a.nome.localeCompare(b.nome))}
          aoClicar={(p) => setForm(paraForm(p))}
          vazio="Nenhum produto cadastrado."
          colunas={[
            { titulo: 'Produto', valor: (p) => <span className="font-medium">{p.nome}{p.revenda && <Etiqueta cor="azul" className="ml-2">Revenda</Etiqueta>}</span> },
            { titulo: 'Categoria', valor: (p) => p.categoria || '—' },
            {
              titulo: 'Ficha',
              valor: (p) => {
                const f = fichaAtual(state, p.id)
                return f ? <Etiqueta cor="verde">v{f.versao} · {numero(f.unidadesPorPacote)} un/pct</Etiqueta> : <Etiqueta cor="amarelo">sem ficha</Etiqueta>
              },
            },
            {
              titulo: 'Custo real',
              direita: true,
              valor: (p) => {
                const r = resultadoProduto(state, p, custos).resultado
                return (
                  <>
                    {moeda(r?.custoReal)}
                    {r?.custoAdicionais > 0 && <span className="block text-xs text-slate-400">+ {moeda(r.custoAdicionais, 2)} adicionais</span>}
                  </>
                )
              },
            },
            { titulo: 'Preço', direita: true, valor: (p) => moeda(resultadoProduto(state, p, custos).preco) },
            {
              titulo: 'Lucro',
              direita: true,
              valor: (p) => {
                const r = resultadoProduto(state, p, custos).resultado
                return <span className={r?.lucroLiquido < 0 ? 'text-red-600' : ''}>{moeda(r?.lucroLiquido)}</span>
              },
            },
            {
              titulo: 'Margem',
              direita: true,
              valor: (p) => {
                const m = resultadoProduto(state, p, custos).resultado?.margemLiquidaPct
                return <span className={`font-medium ${corMargem(m, p)}`}>{pctFmt(m)}</span>
              },
            },
            { titulo: 'Markup', direita: true, valor: (p) => { const mk = resultadoProduto(state, p, custos).resultado?.markup; return mk ? `${numero(mk, 2)}×` : '—' } },
            { titulo: 'Em estoque', direita: true, valor: (p) => `${numero(estoque[p.id] || 0)} pct` },
            { titulo: '', valor: (p) => <>{p.ativo === false && <Etiqueta>Arquivado</Etiqueta>} <AcoesCadastro tabela="produtos" item={p} aoEditar={(x) => setForm(paraForm(x))} /></> },
          ]}
        />
      </Card>
      <p className="text-sm text-slate-500">
        O custo pode ser digitado aqui ou vir da <Link className="text-indigo-600 underline" to="/fichas">ficha técnica</Link>. O histórico de preços fica em{' '}
        <Link className="text-indigo-600 underline" to="/precos">Preços e margens</Link>.
      </p>

      <Modal titulo={form?.id ? 'Editar produto' : 'Novo produto'} aberto={!!form} aoFechar={() => setForm(null)} largo>
        {form && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
            {/* ------------------------------------------------ formulário */}
            <div className="grid grid-cols-1 content-start gap-4 sm:grid-cols-3">
              <Campo rotulo="Nome *" className="sm:col-span-2">
                <Entrada value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Caixa Oitavada Nº30" autoFocus />
              </Campo>
              <Campo rotulo="Código">
                <Entrada value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} />
              </Campo>
              <Campo rotulo="Categoria" className="sm:col-span-3">
                <Entrada value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} />
              </Campo>

              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm sm:col-span-3">
                <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-indigo-600" checked={!!form.revenda} onChange={(e) => setForm({ ...form, revenda: e.target.checked })} />
                <span>
                  <span className="font-medium text-slate-800">Produto de revenda</span>
                  <span className="block text-slate-500">Compro pronto e revendo (ex.: envelope, mesinha). Não passa pela Produção: ao vender, sai direto do estoque da matéria-prima indicada na ficha técnica.</span>
                </span>
              </label>

              {/* custo e preço */}
              <p className="text-xs font-semibold uppercase text-indigo-600 sm:col-span-3">Custo e preço (por pacote)</p>
              <Campo
                rotulo="Custo do produto (R$)"
                className="sm:col-span-1"
                ajuda={custoFicha !== null ? `Vazio = usa a ficha técnica (${moeda(custoFicha, 2)})` : 'Quanto custa produzir 1 pacote'}
              >
                <Numero value={form.custoBase} onChange={(v) => setForm({ ...form, custoBase: v })} placeholder={custoFicha !== null ? numero(custoFicha, 2) : 'Ex.: 26,30'} />
              </Campo>
              <Campo rotulo="Preço de venda (R$)" ajuda="Quanto você cobra por pacote">
                <Numero value={form.precoVenda} onChange={(v) => setForm({ ...form, precoVenda: v })} placeholder="Ex.: 48,00" />
              </Campo>
              <div />

              {/* custos adicionais */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 sm:col-span-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase text-slate-600">Custos adicionais</p>
                  <span className="text-xs text-slate-500">Total: {moeda(calc.custoAdicionais, 2)}</span>
                </div>
                {form.custosAdicionais.length === 0 && <p className="mb-2 text-sm text-slate-400">Plástico, tinta, etiqueta, cola… tudo que entra no pacote além do custo do produto.</p>}
                <div className="space-y-2">
                  {form.custosAdicionais.map((a, i) => (
                    <div key={i} className="grid grid-cols-[minmax(0,1fr)_6.5rem_auto] items-center gap-2">
                      <Entrada value={a.descricao} onChange={(e) => mudarAdicional(i, 'descricao', e.target.value)} placeholder="Ex.: Plástico" />
                      <Numero value={a.valor} onChange={(v) => mudarAdicional(i, 'valor', v)} placeholder="R$ / pacote" />
                      <button type="button" className="flex h-11 w-9 items-center justify-center text-xl text-slate-400 hover:text-red-600 sm:h-9" onClick={() => tirarAdicional(i)} aria-label="Remover">
                        ×
                      </button>
                    </div>
                  ))}
                </div>
                <Botao variante="secundario" className="mt-2" onClick={addAdicional}>
                  + Adicionar custo
                </Botao>
              </div>

              <p className="text-xs font-semibold uppercase text-slate-500 sm:col-span-3">Descontos sobre o preço de venda</p>
              <Campo rotulo="Impostos (%)" ajuda="Simples, ICMS etc.">
                <Numero value={form.impostosPct} onChange={(v) => setForm({ ...form, impostosPct: v })} />
              </Campo>
              <Campo rotulo="Despesas variáveis (%)" ajuda="Comissão, taxa de cartão">
                <Numero value={form.despesasVarPct} onChange={(v) => setForm({ ...form, despesasVarPct: v })} />
              </Campo>
              <Campo rotulo="Frete de entrega (R$/pacote)">
                <Numero value={form.fretePorPacote} onChange={(v) => setForm({ ...form, fretePorPacote: v })} />
              </Campo>

              <p className="text-xs font-semibold uppercase text-slate-500 sm:col-span-3">Margens (para os alertas)</p>
              <Campo rotulo="Margem desejada (%)" ajuda="Usada no preço sugerido">
                <Numero value={form.margemAlvoPct} onChange={(v) => setForm({ ...form, margemAlvoPct: v })} />
              </Campo>
              <Campo rotulo="Margem mínima (%)" ajuda="Abaixo: alerta de Atenção">
                <Numero value={form.margemMinimaPct} onChange={(v) => setForm({ ...form, margemMinimaPct: v })} />
              </Campo>
              <Campo rotulo="Margem crítica (%)" ajuda="Abaixo: alerta Crítico">
                <Numero value={form.margemCriticaPct} onChange={(v) => setForm({ ...form, margemCriticaPct: v })} />
              </Campo>
              {form.id && (
                <label className="flex items-center gap-2 text-sm sm:col-span-3">
                  <input type="checkbox" checked={form.ativo !== false} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} /> Ativo
                </label>
              )}
            </div>

            {/* ------------------------------------------------ resultado ao vivo */}
            <div className="space-y-3 rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase text-indigo-600">Resultado por pacote</p>

              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                <LinhaConta rotulo={usaFicha ? 'Custo (ficha técnica)' : 'Custo do produto'} valor={moeda(calc.custoBase, 2)} />
                {form.custosAdicionais
                  .filter((a) => Number(a.valor) > 0)
                  .map((a, i) => (
                    <LinhaConta key={i} rotulo={`+ ${a.descricao || 'Adicional'}`} valor={moeda(Number(a.valor), 2)} />
                  ))}
                <LinhaConta forte rotulo="Custo real" valor={moeda(calc.custoReal, 2)} />
              </div>

              {temPreco ? (
                <>
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <LinhaConta rotulo="Preço de venda" valor={moeda(calc.preco, 2)} />
                    <LinhaConta rotulo="− Custo real" valor={moeda(calc.custoReal, 2)} />
                    <LinhaConta forte rotulo="Lucro bruto" valor={moeda(calc.lucroBruto, 2)} negativo={calc.lucroBruto < 0} />
                    {temDeducoes && (
                      <>
                        {calc.impostos > 0 && <LinhaConta rotulo="− Impostos" valor={moeda(calc.impostos, 2)} />}
                        {calc.despesas > 0 && <LinhaConta rotulo="− Despesas e frete" valor={moeda(calc.despesas, 2)} />}
                        <LinhaConta forte rotulo="Lucro líquido" valor={moeda(calc.lucroLiquido, 2)} negativo={calc.lucroLiquido < 0} />
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Item rotulo={temDeducoes ? 'Margem líquida' : 'Margem de lucro'} valor={pctFmt(calc.margemLiquidaPct)} cor={corMargem(calc.margemLiquidaPct, form)} detalhe="lucro ÷ preço" />
                    <Item rotulo="Markup" valor={calc.markup ? `${numero(calc.markup, 2)}×` : '—'} detalhe={calc.markupPct !== null ? `${pctFmt(calc.markupPct)} sobre o custo` : null} />
                    {temDeducoes && <Item rotulo="Margem bruta" valor={pctFmt(calc.margemBrutaPct)} detalhe="antes de impostos" />}
                    <Item rotulo="Custo no preço" valor={pctFmt(calc.custoSobrePrecoPct)} detalhe="quanto do preço é custo" />
                  </div>

                  {calc.lucroLiquido < 0 && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">Prejuízo: cada pacote vendido perde {moeda(-calc.lucroLiquido, 2)}.</p>}
                </>
              ) : (
                <p className="text-sm text-slate-500">Informe o preço de venda para ver o lucro e a margem.</p>
              )}

              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                <LinhaConta rotulo="Preço mínimo (lucro zero)" valor={moeda(calc.precoMinimo, 2)} />
                <LinhaConta rotulo={`Preço sugerido (${pctFmt(Number(form.margemAlvoPct) || 0, 0)} de margem)`} valor={calc.precoSugerido ? moeda(calc.precoSugerido, 2) : '—'} />
                {calc.precoSugerido > 0 && (
                  <button type="button" className="mt-1 text-xs font-medium text-indigo-600 hover:underline" onClick={() => setForm({ ...form, precoVenda: Number(calc.precoSugerido.toFixed(2)) })}>
                    Usar o preço sugerido
                  </button>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 lg:col-span-2">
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
