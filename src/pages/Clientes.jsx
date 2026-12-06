import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDados } from '../lib/dados/contexto.jsx'
import { salvarCliente } from '../lib/dados/servicos.js'
import { vendasAtivas } from '../lib/dados/derivados.js'
import { dataFmt, linkWhatsapp, moeda } from '../lib/formato.js'
import AcoesCadastro from '../components/AcoesCadastro.jsx'
import { Alternar, Botao, Campo, Card, Entrada, Etiqueta, Modal, Pagina, Tabela } from '../components/ui.jsx'

const NOVO = { nome: '', documento: '', telefone: '', cidade: '', endereco: '', observacoes: '', ativo: true }

export default function Clientes() {
  const { state, executar } = useDados()
  const [form, setForm] = useState(null)
  const [verArquivados, setVerArquivados] = useState(false)
  const [busca, setBusca] = useState('')

  const resumo = {}
  for (const v of vendasAtivas(state)) {
    const r = (resumo[v.clienteId] ||= { total: 0, aReceber: 0, vencido: 0, ultima: null, vendas: 0 })
    r.total += v.valorTotal
    r.aReceber += v.saldo
    if (v.status === 'vencido') r.vencido += v.saldo
    r.vendas += 1
    if (!r.ultima || v.data > r.ultima) r.ultima = v.data
  }

  const termo = busca.trim().toLowerCase()
  const linhas = state.clientes
    .filter((x) => !x.excluidoEm && (verArquivados || x.ativo !== false))
    .filter((c) => !termo || [c.nome, c.cidade, c.telefone, c.documento].some((t) => String(t || '').toLowerCase().includes(termo)))
    .sort((a, b) => a.nome.localeCompare(b.nome))

  async function salvar() {
    await executar((db) => salvarCliente(db, form), 'Cliente salvo.')
    setForm(null)
  }

  return (
    <Pagina titulo="Clientes" descricao="Quem compra da fábrica. O total comprado e o valor em aberto vêm das vendas registradas." acoes={<Botao onClick={() => setForm(NOVO)}>+ Novo cliente</Botao>}>
      <Card acoes={<Alternar rotulo="Mostrar clientes arquivados" marcado={verArquivados} aoMudar={setVerArquivados} />}>
        {state.clientes.length > 3 && <Entrada type="search" className="mb-4" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, cidade, telefone…" aria-label="Buscar cliente" />}
        <Tabela
          linhas={linhas}
          aoClicar={(c) => setForm(c)}
          vazio={state.clientes.length ? 'Nenhum cliente com essa busca.' : 'Nenhum cliente cadastrado ainda.'}
          colunas={[
            { titulo: 'Cliente', valor: (c) => <span className="font-medium">{c.nome}</span> },
            {
              titulo: 'Telefone',
              valor: (c) => {
                const wa = linkWhatsapp(c.telefone)
                return c.telefone ? (
                  <span>
                    <span className="whitespace-nowrap">{c.telefone}</span>
                    {wa && (
                      <a href={wa} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="block text-xs font-medium text-emerald-700 underline md:ml-2 md:inline">
                        WhatsApp
                      </a>
                    )}
                  </span>
                ) : (
                  '—'
                )
              },
            },
            { titulo: 'Cidade', valor: (c) => c.cidade || '—' },
            { titulo: 'Última compra', valor: (c) => dataFmt(resumo[c.id]?.ultima) },
            { titulo: 'Total comprado', direita: true, valor: (c) => moeda(resumo[c.id]?.total || 0, 2) },
            {
              titulo: 'Em aberto',
              direita: true,
              valor: (c) => {
                const r = resumo[c.id]
                if (!r?.aReceber) return <span className="text-slate-400">—</span>
                return <span className={r.vencido ? 'font-semibold text-red-600' : 'text-indigo-700'}>{moeda(r.aReceber, 2)}</span>
              },
            },
            {
              titulo: '',
              valor: (c) => (
                <div className="flex flex-wrap items-center justify-end gap-x-1">
                  {c.ativo === false && <Etiqueta>Arquivado</Etiqueta>}
                  {c.ativo !== false && (
                    <Link to="/vendas" state={{ novaVenda: Date.now(), clienteId: c.id }} className="inline-flex min-h-11 items-center rounded-md px-3 py-2 text-sm font-medium text-indigo-600 hover:bg-indigo-50 sm:min-h-0 sm:px-2 sm:py-1 sm:text-xs">
                      + Venda
                    </Link>
                  )}
                  <AcoesCadastro tabela="clientes" item={c} aoEditar={setForm} />
                </div>
              ),
            },
          ]}
        />
      </Card>
      <p className="text-sm text-slate-500">
        Toque em “+ Venda” no cliente para já abrir a venda com ele, ou vá em <Link className="text-indigo-600 underline" to="/vendas">Vendas</Link>.
      </p>

      <Modal titulo={form?.id ? 'Editar cliente' : 'Novo cliente'} aberto={!!form} aoFechar={() => setForm(null)}>
        {form && <FormCliente form={form} setForm={setForm} aoSalvar={salvar} aoCancelar={() => setForm(null)} />}
      </Modal>
    </Pagina>
  )
}

export function FormCliente({ form, setForm, aoSalvar, aoCancelar }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Campo rotulo="Nome / razão social *" className="sm:col-span-2">
        <Entrada value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} autoFocus placeholder="Ex.: Pizzaria Bella Napoli" />
      </Campo>
      <Campo rotulo="Telefone / WhatsApp">
        <Entrada type="tel" inputMode="tel" autoComplete="tel" value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} placeholder="(15) 99999-0000" />
      </Campo>
      <Campo rotulo="CNPJ / CPF">
        <Entrada inputMode="numeric" value={form.documento} onChange={(e) => setForm({ ...form, documento: e.target.value })} />
      </Campo>
      <Campo rotulo="Cidade">
        <Entrada value={form.cidade} onChange={(e) => setForm({ ...form, cidade: e.target.value })} />
      </Campo>
      <Campo rotulo="Endereço">
        <Entrada value={form.endereco} onChange={(e) => setForm({ ...form, endereco: e.target.value })} />
      </Campo>
      <Campo rotulo="Observações" className="sm:col-span-2">
        <Entrada value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} placeholder="Ex.: paga sempre no dia 10" />
      </Campo>
      {form.id && (
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" className="h-5 w-5 accent-indigo-600 sm:h-4 sm:w-4" checked={form.ativo !== false} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} /> Ativo
        </label>
      )}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Botao variante="secundario" onClick={aoCancelar}>
          Cancelar
        </Botao>
        <Botao onClick={aoSalvar}>Salvar</Botao>
      </div>
    </div>
  )
}
