import { createPortal } from 'react-dom'

// Componentes visuais reutilizáveis.

export function Pagina({ titulo, descricao, acoes, children }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{titulo}</h1>
          {descricao && <p className="mt-1 max-w-3xl text-sm text-slate-500">{descricao}</p>}
        </div>
        {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
      </div>
      {children}
    </div>
  )
}

export function Card({ titulo, acoes, children, className = '' }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      {(titulo || acoes) && (
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
          {titulo && <h2 className="font-semibold text-slate-800">{titulo}</h2>}
          {acoes}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  )
}

const VARIANTES = {
  primario: 'bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-indigo-300',
  secundario: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:text-slate-400',
  perigo: 'bg-white text-red-600 border border-red-200 hover:bg-red-50',
  fantasma: 'text-indigo-600 hover:bg-indigo-50',
}

export function Botao({ variante = 'primario', className = '', ...props }) {
  return <button type="button" className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition disabled:cursor-not-allowed ${VARIANTES[variante]} ${className}`} {...props} />
}

export function Campo({ rotulo, ajuda, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">{rotulo}</span>
      {children}
      {ajuda && <span className="mt-1 block text-xs text-slate-400">{ajuda}</span>}
    </label>
  )
}

const inputCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-100'

export function Entrada({ className = '', ...props }) {
  return <input className={`${inputCls} ${className}`} {...props} />
}

export function Numero({ value, onChange, className = '', ...props }) {
  return <input type="number" step="any" inputMode="decimal" className={`${inputCls} ${className}`} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...props} />
}

export function Selecao({ opcoes, vazio = 'Selecione…', className = '', ...props }) {
  return (
    <select className={`${inputCls} ${className}`} {...props}>
      {vazio !== null && <option value="">{vazio}</option>}
      {opcoes.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function Tabela({ colunas, linhas, vazio = 'Nenhum registro.', aoClicar, chave = (l) => l.id, rodape }) {
  if (!linhas.length) return <Vazio>{vazio}</Vazio>
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
            {colunas.map((c) => (
              <th key={c.titulo} className={`whitespace-nowrap px-5 py-2 font-medium ${c.direita ? 'text-right' : ''}`}>
                {c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, i) => (
            <tr key={chave(l, i)} onClick={aoClicar ? () => aoClicar(l) : undefined} className={`border-b border-slate-100 last:border-0 ${aoClicar ? 'cursor-pointer hover:bg-indigo-50/50' : ''} ${l._apagado ? 'text-slate-400 line-through' : ''}`}>
              {colunas.map((c) => (
                <td key={c.titulo} className={`px-5 py-2.5 ${c.direita ? 'text-right tabular-nums' : ''} ${c.classe || ''}`}>
                  {c.valor(l, i)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {rodape && <tfoot className="border-t-2 border-slate-200 font-semibold">{rodape}</tfoot>}
      </table>
    </div>
  )
}

export function Vazio({ children }) {
  return <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{children}</p>
}

const CORES = {
  cinza: 'bg-slate-100 text-slate-700',
  verde: 'bg-emerald-100 text-emerald-800',
  amarelo: 'bg-amber-100 text-amber-800',
  laranja: 'bg-orange-100 text-orange-800',
  vermelho: 'bg-red-100 text-red-800',
  azul: 'bg-indigo-100 text-indigo-800',
}

export function Etiqueta({ cor = 'cinza', children }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${CORES[cor]}`}>{children}</span>
}

export const COR_NIVEL = { atencao: 'amarelo', critico: 'laranja', prejuizo: 'vermelho' }
export const ROTULO_NIVEL = { atencao: 'Atenção', critico: 'Crítico', prejuizo: 'Prejuízo' }

export function Indicador({ rotulo, valor, detalhe, cor = 'text-slate-900' }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{rotulo}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${cor}`}>{valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-slate-500">{detalhe}</p>}
    </div>
  )
}

export function Modal({ titulo, aberto, aoFechar, children, largo }) {
  if (!aberto) return null
  // Portal: a janela é desenhada direto no <body>, fora de tabelas e botões.
  return createPortal(
    <div className="fixed inset-0 z-50 whitespace-normal text-left flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 sm:p-10" onMouseDown={aoFechar}>
      <div className={`w-full ${largo ? 'max-w-5xl' : 'max-w-xl'} rounded-xl bg-white shadow-xl`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2 className="font-semibold text-slate-800">{titulo}</h2>
          <button className="text-2xl leading-none text-slate-400 hover:text-slate-700" onClick={aoFechar} aria-label="Fechar">
            ×
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

/** Linha "rótulo …… valor" usada nos detalhamentos de cálculo. */
export function Linha({ rotulo, valor, forte, sub }) {
  return (
    <div className={`flex justify-between gap-4 py-1 ${forte ? 'border-t border-slate-200 pt-2 font-semibold text-slate-900' : 'text-slate-600'}`}>
      <span>
        {rotulo}
        {sub && <span className="block text-xs text-slate-400">{sub}</span>}
      </span>
      <span className="tabular-nums">{valor}</span>
    </div>
  )
}

/** Botões pequenos de ação dentro de uma linha da tabela (não disparam o clique da linha). */
export function Acoes({ children }) {
  return (
    <div className="flex justify-end gap-1 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
      {children}
    </div>
  )
}

const ACAO_CORES = {
  normal: 'text-indigo-600 hover:bg-indigo-50',
  perigo: 'text-red-600 hover:bg-red-50',
  neutro: 'text-slate-600 hover:bg-slate-100',
}

export function BotaoAcao({ cor = 'normal', ...props }) {
  return <button type="button" className={`rounded-md px-2 py-1 text-xs font-medium ${ACAO_CORES[cor]}`} {...props} />
}

export function Alternar({ rotulo, marcado, aoMudar }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
      <input type="checkbox" checked={marcado} onChange={(e) => aoMudar(e.target.checked)} />
      {rotulo}
    </label>
  )
}
