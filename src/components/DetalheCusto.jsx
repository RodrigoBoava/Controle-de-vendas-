// Mostra de onde vem cada centavo do custo de um pacote (rastreabilidade).
import { moeda, numero, dataFmt, unidadeFmt } from '../lib/formato.js'
import { Linha, Tabela } from './ui.jsx'

export default function DetalheCusto({ custeio, pacotes = 1 }) {
  if (!custeio) return null
  const q = Number(pacotes) || 1
  return (
    <div className="space-y-4">
      {!custeio.completo && (
        <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          <strong>Custo incompleto:</strong> {custeio.pendencias.join('; ')}
        </div>
      )}
      <Tabela
        chave={(l, i) => i}
        linhas={custeio.linhas}
        colunas={[
          { titulo: 'Componente', valor: (l) => l.nome },
          {
            titulo: q > 1 ? `Qtd. (${numero(q)} pct)` : 'Qtd./pacote',
            direita: true,
            valor: (l) => (l.tipo === 'custo' ? '—' : `${numero((l.quantidadeLiquida + l.quantidadeDesperdicio) * q, 4)} ${unidadeFmt(l.unidade)}`),
          },
          { titulo: 'Desperd.', direita: true, valor: (l) => (l.tipo === 'custo' ? '—' : `${numero(l.desperdicioPct, 1)}%`) },
          { titulo: 'Custo unit.', direita: true, valor: (l) => (l.tipo === 'custo' ? 'fixo/pct' : moeda(l.custoUnitario, 4)) },
          { titulo: 'Custo', direita: true, valor: (l) => <strong>{moeda(l.custo * q, q > 1 ? 2 : 4)}</strong> },
          {
            titulo: 'Origem do valor',
            valor: (l) =>
              l.tipo === 'custo' ? (
                <span className="text-xs text-slate-500">Ficha técnica</span>
              ) : l.origem ? (
                <span className="text-xs text-slate-500">
                  Compra {dataFmt(l.origem.data)} · {l.origem.fornecedorNome} · NF {l.origem.numeroNf || 's/n'}
                </span>
              ) : (
                <span className="text-xs text-amber-700">sem compra</span>
              ),
          },
        ]}
      />
      <div className="ml-auto max-w-sm text-sm">
        <Linha rotulo="Materiais (líquido)" valor={moeda((custeio.custoMateriais - custeio.custoDesperdicio) * q, 2)} />
        <Linha rotulo="Desperdício previsto" valor={moeda(custeio.custoDesperdicio * q, 2)} />
        <Linha rotulo="Custos adicionais" valor={moeda(custeio.custoAdicionais * q, 2)} />
        <Linha rotulo={q > 1 ? `Custo de ${numero(q)} pacotes` : 'Custo por pacote'} valor={moeda(custeio.custoPorPacote * q, 2)} forte />
        {q === 1 && custeio.custoPorUnidade !== null && <Linha rotulo="Custo por unidade" valor={moeda(custeio.custoPorUnidade, 4)} />}
      </div>
    </div>
  )
}
