import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDados } from '../lib/dados/contexto.jsx'
import { salvarProduto } from '../lib/dados/servicos.js'
import { analiseProduto, custosVigentes, fichaAtual, saldoProdutos } from '../lib/dados/derivados.js'
import { moeda, numero, pctFmt } from '../lib/formato.js'
import AcoesCadastro from '../components/AcoesCadastro.jsx'
import { Alternar, Botao, Campo, Card, Entrada, Etiqueta, Modal, Numero, Pagina, Tabela } from '../components/ui.jsx'

const NOVO = { nome: '', codigo: '', categoria: 'caixas', impostosPct: '', despesasVarPct: '', fretePorPacote: '', margemMinimaPct: 30, margemCriticaPct: 15, margemAlvoPct: 35, ativo: true }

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

  return (
    <Pagina
      titulo="Produtos"
      descricao="Produtos fabricados e os parâmetros usados nos cálculos de preço (impostos, despesas variáveis, frete e margens)."
      acoes={<Botao onClick={() => setForm(NOVO)}>+ Novo produto</Botao>}
    >
      <Card acoes={<Alternar rotulo="Mostrar produtos arquivados" marcado={verArquivados} aoMudar={setVerArquivados} />}>
        <Tabela
          linhas={[...state.produtos].filter((x) => verArquivados || x.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome))}
          aoClicar={setForm}
          vazio="Nenhum produto cadastrado."
          colunas={[
            { titulo: 'Produto', valor: (p) => <span className="font-medium">{p.nome}</span> },
            { titulo: 'Categoria', valor: (p) => p.categoria || '—' },
            {
              titulo: 'Ficha',
              valor: (p) => {
                const f = fichaAtual(state, p.id)
                return f ? <Etiqueta cor="verde">v{f.versao} · {numero(f.unidadesPorPacote)} un/pct</Etiqueta> : <Etiqueta cor="amarelo">sem ficha</Etiqueta>
              },
            },
            { titulo: 'Custo/pacote', direita: true, valor: (p) => moeda(analiseProduto(state, p, custos).custeio?.custoPorPacote) },
            { titulo: 'Preço', direita: true, valor: (p) => moeda(analiseProduto(state, p, custos).preco?.preco) },
            { titulo: 'Margem', direita: true, valor: (p) => pctFmt(analiseProduto(state, p, custos).analise?.margemPct) },
            { titulo: 'Margem mín.', direita: true, valor: (p) => pctFmt(p.margemMinimaPct) },
            { titulo: 'Em estoque', direita: true, valor: (p) => `${numero(estoque[p.id] || 0)} pct` },
            { titulo: '', valor: (p) => <>{p.ativo === false && <Etiqueta>Arquivado</Etiqueta>} <AcoesCadastro tabela="produtos" item={p} aoEditar={setForm} /></> },
          ]}
        />
      </Card>
      <p className="text-sm text-slate-500">
        Depois de cadastrar, monte a <Link className="text-indigo-600 underline" to="/fichas">ficha técnica</Link> e defina o preço em <Link className="text-indigo-600 underline" to="/precos">Preços e margens</Link>.
      </p>

      <Modal titulo={form?.id ? 'Editar produto' : 'Novo produto'} aberto={!!form} aoFechar={() => setForm(null)}>
        {form && (
          <div className="grid gap-4 sm:grid-cols-3">
            <Campo rotulo="Nome *" className="sm:col-span-2">
              <Entrada value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Caixa Oitavada Nº30" autoFocus />
            </Campo>
            <Campo rotulo="Código">
              <Entrada value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} />
            </Campo>
            <Campo rotulo="Categoria" className="sm:col-span-3">
              <Entrada value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} />
            </Campo>
            <p className="text-xs font-semibold uppercase text-slate-500 sm:col-span-3">Sobre o preço de venda</p>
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
            <div className="flex justify-end gap-2 sm:col-span-3">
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
