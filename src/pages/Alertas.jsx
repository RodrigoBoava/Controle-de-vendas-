import { Link } from 'react-router-dom'
import { useDados } from '../lib/dados/contexto.jsx'
import { alertas as calcAlertas } from '../lib/dados/derivados.js'
import { moeda, pctFmt, dataFmt } from '../lib/formato.js'
import { Card, COR_NIVEL, Etiqueta, Pagina, ROTULO_NIVEL, Vazio } from '../components/ui.jsx'

export function CartaoAlerta({ a }) {
  const borda = { atencao: 'border-amber-300', critico: 'border-orange-400', prejuizo: 'border-red-500' }[a.nivel] || 'border-slate-200'
  return (
    <div className={`rounded-xl border-l-4 ${borda} border-y border-r border-y-slate-200 border-r-slate-200 bg-white p-4 shadow-sm`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-slate-900">{a.produto.nome}</p>
        {a.nivel && <Etiqueta cor={COR_NIVEL[a.nivel]}>{ROTULO_NIVEL[a.nivel]}</Etiqueta>}
      </div>
      <ul className="mt-2 list-inside list-disc space-y-0.5 text-sm text-slate-700">
        {a.mensagens.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div>
          <p className="text-xs text-slate-500">Preço atual</p>
          <p className="font-semibold">{moeda(a.preco.preco, 2)}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Preço sugerido</p>
          <p className="font-semibold text-indigo-700">{a.precoSugerido ? moeda(a.precoSugerido, 2) : 'impossível'}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Margem atual / mínima</p>
          <p className="font-semibold">
            {pctFmt(a.atual.margemPct)} / {pctFmt(a.produto.margemMinimaPct)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Custo/pct: na data do preço → hoje</p>
          <p className="font-semibold">
            {moeda(a.preco.custoReferencia, 2)} → {moeda(a.atual.custoPacote, 2)}
          </p>
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Preço definido em {dataFmt(a.preco.data)}. A decisão de reajuste é sua — <Link className="text-indigo-600 underline" to="/precos">revisar preço</Link>.
      </p>
    </div>
  )
}

export default function Alertas() {
  const { state } = useDados()
  const lista = calcAlertas(state)
  const comAlerta = lista.filter((a) => a.nivel)
  const ok = lista.filter((a) => !a.nivel)

  return (
    <Pagina
      titulo="Alertas de reajuste de preço"
      descricao="Recalculados automaticamente a cada nova compra de matéria-prima, alteração de custos adicionais ou nova versão da ficha técnica. Atenção: abaixo da margem mínima · Crítico: abaixo da margem crítica · Prejuízo: preço abaixo do custo total aplicável."
    >
      {!lista.length && <Vazio>Nenhum produto com ficha técnica e preço definidos ainda.</Vazio>}
      {lista.length > 0 && !comAlerta.length && <p className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">Todos os produtos estão dentro da margem mínima.</p>}
      <div className="space-y-3">
        {comAlerta.map((a) => (
          <CartaoAlerta key={a.produto.id} a={a} />
        ))}
      </div>
      {ok.length > 0 && (
        <Card titulo="Produtos dentro da meta">
          <ul className="divide-y divide-slate-100 text-sm">
            {ok.map((a) => (
              <li key={a.produto.id} className="flex justify-between py-2">
                <span>{a.produto.nome}</span>
                <span className="text-slate-600">
                  margem {pctFmt(a.atual.margemPct)} (mín. {pctFmt(a.produto.margemMinimaPct)})
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Pagina>
  )
}
