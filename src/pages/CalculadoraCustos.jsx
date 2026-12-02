import { useState } from 'react'
import { useDados } from '../lib/dados/contexto.jsx'
import { custeioProduto, porId, saldoMaterias, ativos } from '../lib/dados/derivados.js'
import { numero, unidadeFmt } from '../lib/formato.js'
import { Campo, Card, Etiqueta, Numero, Pagina, Selecao, Tabela, Vazio } from '../components/ui.jsx'
import DetalheCusto from '../components/DetalheCusto.jsx'

export default function CalculadoraCustos() {
  const { state } = useDados()
  const [produtoId, setProdutoId] = useState(state.produtos[0]?.id || '')
  const [pacotes, setPacotes] = useState(100)
  const custeio = produtoId ? custeioProduto(state, produtoId) : null
  const saldos = saldoMaterias(state)
  const materias = porId(state.materias_primas)
  const q = Number(pacotes) || 0

  const consumo = (custeio?.linhas || [])
    .filter((l) => l.tipo !== 'custo')
    .map((l) => {
      const porPacote = l.quantidadeLiquida + l.quantidadeDesperdicio
      const saldo = saldos[l.materiaId] || 0
      return { id: l.materiaId, nome: l.nome, unidade: l.unidade, porPacote, necessario: porPacote * q, saldo, possivel: porPacote ? Math.floor(saldo / porPacote + 1e-9) : Infinity }
    })
  const maximo = consumo.length ? Math.min(...consumo.map((c) => c.possivel)) : null

  return (
    <Pagina titulo="Calculadora de custos de produção" descricao="Quanto custa produzir um lote com os preços vigentes de hoje e quanto dá para produzir com o estoque atual. Não grava nada.">
      <Card>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Campo rotulo="Produto" className="sm:col-span-2">
            <Selecao opcoes={ativos(state.produtos).map((p) => ({ value: p.id, label: p.nome }))} value={produtoId} onChange={(e) => setProdutoId(e.target.value)} />
          </Campo>
          <Campo rotulo="Pacotes">
            <Numero value={pacotes} onChange={setPacotes} />
          </Campo>
        </div>
      </Card>
      {produtoId && !custeio && <Vazio>Este produto não tem ficha técnica.</Vazio>}
      {custeio && (
        <>
          <Card titulo={`Custo de ${numero(q)} pacotes (ficha v${custeio.ficha.versao})`}>
            <DetalheCusto custeio={custeio} pacotes={q} />
          </Card>
          <Card titulo="Matéria-prima necessária × estoque">
            <Tabela
              linhas={consumo}
              colunas={[
                { titulo: 'Matéria-prima', valor: (c) => c.nome },
                { titulo: 'Por pacote', direita: true, valor: (c) => `${numero(c.porPacote, 4)} ${unidadeFmt(c.unidade)}` },
                { titulo: 'Necessário', direita: true, valor: (c) => `${numero(c.necessario, 2)} ${unidadeFmt(c.unidade)}` },
                { titulo: 'Em estoque', direita: true, valor: (c) => `${numero(c.saldo, 2)} ${unidadeFmt(materias[c.id]?.unidadeBase)}` },
                { titulo: 'Situação', valor: (c) => (c.saldo >= c.necessario ? <Etiqueta cor="verde">OK</Etiqueta> : <Etiqueta cor="vermelho">Faltam {numero(c.necessario - c.saldo, 2)}</Etiqueta>) },
                { titulo: 'Dá para', direita: true, valor: (c) => `${numero(c.possivel)} pct` },
              ]}
            />
            {maximo !== null && (
              <p className="mt-4 text-sm">
                Com o estoque atual dá para produzir no máximo <strong>{numero(maximo)} pacotes</strong>.
              </p>
            )}
          </Card>
        </>
      )}
    </Pagina>
  )
}
