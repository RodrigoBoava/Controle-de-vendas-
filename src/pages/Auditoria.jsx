import { useEffect, useState } from 'react'
import { useDados } from '../lib/dados/contexto.jsx'
import { dataHoraFmt, hojeISO } from '../lib/formato.js'
import { Botao, Card, Etiqueta, Pagina, Selecao, Tabela } from '../components/ui.jsx'
import Confirmar from '../components/Confirmar.jsx'

const ENTIDADES = {
  fornecedores: 'Fornecedor',
  materias_primas: 'Matéria-prima',
  produtos: 'Produto',
  compras: 'Compra',
  fichas_tecnicas: 'Ficha técnica',
  precos_produto: 'Preço',
  producoes: 'Produção',
  perdas: 'Perda',
  movimentos_estoque: 'Estoque',
  clientes: 'Cliente',
  vendas: 'Venda',
  recebimentos: 'Recebimento',
}
const ACOES = { criar: ['Criou', 'verde'], alterar: ['Alterou', 'amarelo'], registrar: ['Registrou', 'azul'], estornar: ['Excluiu/corrigiu', 'vermelho'], nova_versao: ['Nova versão', 'azul'], definir_preco: ['Definiu preço', 'azul'], ajuste_estoque: ['Ajuste', 'amarelo'], excluir: ['Excluiu', 'vermelho'], corrigir: ['Corrigiu', 'amarelo'], receber: ['Recebeu', 'verde'], arquivar: ['Arquivou', 'cinza'], reativar: ['Reativou', 'verde'] }

function resumo(d) {
  if (!d) return ''
  if (d.nome) return d.nome
  if (d.motivo) return `Motivo: ${d.motivo}`
  if (d.preco) return `R$ ${d.preco} (custo na data ${Number(d.custoReferencia).toFixed(2)})`
  if (d.versao) return `versão ${d.versao}`
  if (d.numeroNf !== undefined) return `NF ${d.numeroNf || 's/n'} · total ${d.valorTotal}`
  if (d.pacotes) return `${d.pacotes} pacotes · custo ${d.custoTotal}`
  return ''
}

export default function Auditoria() {
  const { state, db, recarregar, carregarAuditoria } = useDados()
  useEffect(() => {
    carregarAuditoria()
  }, [carregarAuditoria])
  const [filtro, setFiltro] = useState('')
  const [apagar, setApagar] = useState(false)
  const linhas = [...state.auditoria].filter((a) => !filtro || a.entidade === filtro).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))

  function backup() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `backup-controle-${hojeISO()}.json`
    a.click()
  }

  return (
    <Pagina
      titulo="Rastreabilidade"
      descricao="Registro de todas as operações. Nada é apagado: correções aparecem como estornos ou novas versões, com data, hora e motivo."
      acoes={
        <>
          <Botao variante="secundario" onClick={backup}>
            Baixar cópia dos dados ({db.tipo === 'local' ? 'navegador' : 'Supabase'})
          </Botao>
          {db.tipo === 'local' && (
            <Botao variante="perigo" onClick={() => setApagar(true)}>
              Apagar todos os dados
            </Botao>
          )}
        </>
      }
    >
      <Card acoes={<Selecao className="max-w-xs" vazio="Todas as operações" opcoes={Object.entries(ENTIDADES).map(([v, l]) => ({ value: v, label: l }))} value={filtro} onChange={(e) => setFiltro(e.target.value)} />} titulo={`${linhas.length} registros`}>
        <Tabela
          linhas={linhas.slice(0, 500)}
          colunas={[
            { titulo: 'Quando', valor: (a) => dataHoraFmt(a.criadoEm) },
            { titulo: 'Ação', valor: (a) => <Etiqueta cor={ACOES[a.acao]?.[1]}>{ACOES[a.acao]?.[0] || a.acao}</Etiqueta> },
            { titulo: 'O quê', valor: (a) => ENTIDADES[a.entidade] || a.entidade },
            { titulo: 'Detalhe', valor: (a) => <span className="text-slate-600">{resumo(a.dados)}</span> },
            { titulo: 'ID', valor: (a) => <span className="font-mono text-xs text-slate-400">{String(a.entidadeId).slice(0, 8)}</span> },
          ]}
        />
      </Card>
      <Confirmar
        aberto={apagar}
        titulo="Apagar TODOS os dados deste navegador?"
        mensagem="Use para limpar os dados de exemplo ou testes. Isso apaga tudo do modo local e não pode ser desfeito. (Não afeta o Supabase.)"
        rotuloBotao="Apagar tudo"
        palavra="APAGAR"
        aoConfirmar={async () => {
          db.limparTudo()
          await recarregar()
        }}
        aoFechar={() => setApagar(false)}
      />
    </Pagina>
  )
}
