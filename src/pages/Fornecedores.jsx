import { useState } from 'react'
import { useDados } from '../lib/dados/contexto.jsx'
import { salvarFornecedor } from '../lib/dados/servicos.js'
import { itensCompra } from '../lib/dados/derivados.js'
import { moeda, dataFmt } from '../lib/formato.js'
import AcoesCadastro from '../components/AcoesCadastro.jsx'
import { Alternar, Botao, Campo, Card, Entrada, Etiqueta, Modal, Pagina, Tabela } from '../components/ui.jsx'

const NOVO = { nome: '', documento: '', telefone: '', cidade: '', observacoes: '', ativo: true }

export default function Fornecedores() {
  const { state, executar } = useDados()
  const [form, setForm] = useState(null)
  const [verArquivados, setVerArquivados] = useState(false)
  const itens = itensCompra(state)

  const resumo = (id) => {
    const lista = itens.filter((i) => i.fornecedorId === id)
    return { total: lista.reduce((s, i) => s + i.custoTotal, 0), ultima: lista.at(-1)?.data }
  }

  async function salvar() {
    await executar((db) => salvarFornecedor(db, form), 'Fornecedor salvo.')
    setForm(null)
  }

  return (
    <Pagina titulo="Fornecedores" descricao="Quem vende papel, plástico e demais insumos para a fábrica." acoes={<Botao onClick={() => setForm(NOVO)}>+ Novo fornecedor</Botao>}>
      <Card acoes={<Alternar rotulo="Mostrar fornecedores arquivados" marcado={verArquivados} aoMudar={setVerArquivados} />}>
        <Tabela
          linhas={[...state.fornecedores].filter((x) => !x.excluidoEm && (verArquivados || x.ativo !== false)).sort((a, b) => a.nome.localeCompare(b.nome))}
          aoClicar={(f) => setForm(f)}
          vazio="Nenhum fornecedor cadastrado."
          colunas={[
            { titulo: 'Nome', valor: (f) => f.nome },
            { titulo: 'CNPJ/CPF', valor: (f) => f.documento || '—' },
            { titulo: 'Telefone', valor: (f) => f.telefone || '—' },
            { titulo: 'Cidade', valor: (f) => f.cidade || '—' },
            { titulo: 'Última compra', valor: (f) => dataFmt(resumo(f.id).ultima) },
            { titulo: 'Total comprado', direita: true, valor: (f) => moeda(resumo(f.id).total) },
            { titulo: '', valor: (f) => <>{f.ativo === false && <Etiqueta>Arquivado</Etiqueta>} <AcoesCadastro tabela="fornecedores" item={f} aoEditar={setForm} /></> },
          ]}
        />
      </Card>

      <Modal titulo={form?.id ? 'Editar fornecedor' : 'Novo fornecedor'} aberto={!!form} aoFechar={() => setForm(null)}>
        {form && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo rotulo="Nome *" className="sm:col-span-2">
              <Entrada value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} autoFocus />
            </Campo>
            <Campo rotulo="CNPJ / CPF">
              <Entrada value={form.documento} onChange={(e) => setForm({ ...form, documento: e.target.value })} />
            </Campo>
            <Campo rotulo="Telefone">
              <Entrada value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} />
            </Campo>
            <Campo rotulo="Cidade" className="sm:col-span-2">
              <Entrada value={form.cidade} onChange={(e) => setForm({ ...form, cidade: e.target.value })} />
            </Campo>
            <Campo rotulo="Observações" className="sm:col-span-2">
              <Entrada value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} />
            </Campo>
            {form.id && (
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" checked={form.ativo !== false} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} /> Ativo
              </label>
            )}
            <div className="flex justify-end gap-2 sm:col-span-2">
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
