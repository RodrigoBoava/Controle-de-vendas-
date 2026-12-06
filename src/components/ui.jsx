import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { normalizarNumero } from '../lib/formato.js'

// Componentes visuais reutilizáveis.
// Regras de celular (iPhone principalmente):
//  - campos com fonte de 16px no celular: abaixo disso o Safari dá zoom ao tocar no campo;
//  - botões com pelo menos ~44px de altura no celular (área de toque recomendada pela Apple);
//  - tabelas viram cartões abaixo de 768px; modais ocupam a tela inteira.

export function Pagina({ titulo, descricao, acoes, children }) {
  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{titulo}</h1>
          {descricao && <p className="mt-1 max-w-3xl text-sm text-slate-500">{descricao}</p>}
        </div>
        {acoes && <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">{acoes}</div>}
      </div>
      {children}
    </div>
  )
}

export function Card({ titulo, acoes, children, className = '' }) {
  return (
    <section className={`min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      {(titulo || acoes) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
          {titulo && <h2 className="font-semibold text-slate-800">{titulo}</h2>}
          {acoes}
        </div>
      )}
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  )
}

const VARIANTES = {
  primario: 'bg-indigo-600 text-white hover:bg-indigo-700 active:bg-indigo-800 disabled:bg-indigo-300',
  secundario: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 active:bg-slate-100 disabled:text-slate-400',
  perigo: 'bg-white text-red-600 border border-red-200 hover:bg-red-50 active:bg-red-100',
  fantasma: 'text-indigo-600 hover:bg-indigo-50 active:bg-indigo-100',
}

export function Botao({ variante = 'primario', className = '', ...props }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition select-none disabled:cursor-not-allowed sm:min-h-9 sm:px-3.5 ${VARIANTES[variante]} ${className}`}
      {...props}
    />
  )
}

export function Campo({ rotulo, ajuda, children, className = '' }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">{rotulo}</span>
      {children}
      {ajuda && <span className="mt-1 block text-xs text-slate-400">{ajuda}</span>}
    </label>
  )
}

// text-base (16px) no celular evita o zoom automático do iPhone ao focar o campo.
const inputCls =
  'w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-100 disabled:text-slate-500 sm:py-2 sm:text-sm'

export function Entrada({ className = '', ...props }) {
  return <input className={`${inputCls} ${className}`} {...props} />
}

const paraTexto = (v) => (v === null || v === undefined || v === '' ? '' : String(v).replace('.', ','))
const mesmoNumero = (a, b) => (a === '' && b === '') || (a !== '' && b !== '' && Number(a) === Number(b))

/**
 * Campo numérico que funciona no teclado brasileiro do iPhone (vírgula decimal).
 * O <input type="number"> do Safari rejeita "26,30" e apaga o valor; aqui o campo é
 * texto com teclado decimal, e o valor enviado ao formulário usa ponto.
 */
export function Numero({ value, onChange, className = '', ...props }) {
  const [texto, setTexto] = useState(() => paraTexto(value))
  const [anterior, setAnterior] = useState(value)
  // Se o valor mudou por fora (ex.: "usar preço sugerido"), mostra o novo valor.
  if (value !== anterior) {
    setAnterior(value)
    if (!mesmoNumero(normalizarNumero(texto), value === null || value === undefined ? '' : String(value))) setTexto(paraTexto(value))
  }
  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      enterKeyHint="next"
      className={`${inputCls} tabular-nums ${className}`}
      value={texto}
      onChange={(e) => {
        const bruto = e.target.value.replace(/[^\d,.\- ]/g, '')
        setTexto(bruto)
        onChange(normalizarNumero(bruto))
      }}
      {...props}
    />
  )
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

const vazioValor = (v) => v === null || v === undefined || v === false || v === ''

/**
 * Tabela no computador; lista de cartões no celular (abaixo de 768px).
 * No cartão: a 1ª coluna vira o título, colunas sem título (ações, etiquetas) vão para o rodapé,
 * e as demais aparecem como "rótulo: valor" em duas colunas.
 */
export function Tabela({ colunas, linhas, vazio = 'Nenhum registro.', aoClicar, chave = (l) => l.id, rodape, rodapeCelular }) {
  if (!linhas.length) return <Vazio>{vazio}</Vazio>
  const [principal, ...demais] = colunas
  const semTitulo = demais.filter((c) => !c.titulo)
  const comTitulo = demais.filter((c) => c.titulo)
  return (
    <>
      {/* Celular: cartões */}
      <div className="-mx-4 divide-y divide-slate-100 sm:-mx-5 md:hidden">
        {linhas.map((l, i) => (
          <div
            key={chave(l, i)}
            onClick={aoClicar ? () => aoClicar(l) : undefined}
            className={`px-4 py-3 sm:px-5 ${aoClicar ? 'cursor-pointer active:bg-indigo-50' : ''} ${l._apagado ? 'text-slate-400 line-through' : ''}`}
          >
            <div className="min-w-0 font-medium text-slate-900">{principal.valor(l, i)}</div>
            {comTitulo.length > 0 && (
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                {comTitulo.map((c, k) => {
                  const v = c.valor(l, i)
                  if (vazioValor(v)) return null
                  return (
                    <div key={k} className="min-w-0">
                      <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{c.titulo}</dt>
                      <dd className="break-words tabular-nums text-slate-800">{v}</dd>
                    </div>
                  )
                })}
              </dl>
            )}
            {semTitulo.length > 0 && (
              <div className="-mr-2 mt-2 flex flex-wrap items-center justify-end gap-1">
                {semTitulo.map((c, k) => (
                  <span key={k}>{c.valor(l, i)}</span>
                ))}
              </div>
            )}
          </div>
        ))}
        {rodapeCelular ? (
          <div className="bg-slate-50 px-4 py-3 sm:px-5">{rodapeCelular}</div>
        ) : rodape && (
          <div className="overflow-x-auto px-4 py-2 sm:px-5">
            <table className="w-full text-sm">
              <tfoot className="font-semibold">{rodape}</tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Tablet e computador: tabela */}
      <div className="-mx-4 hidden overflow-x-auto sm:-mx-5 md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
              {colunas.map((c, k) => (
                <th key={k} className={`whitespace-nowrap px-5 py-2 font-medium ${c.direita ? 'text-right' : ''}`}>
                  {c.titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((l, i) => (
              <tr
                key={chave(l, i)}
                onClick={aoClicar ? () => aoClicar(l) : undefined}
                className={`border-b border-slate-100 last:border-0 ${aoClicar ? 'cursor-pointer hover:bg-indigo-50/50' : ''} ${l._apagado ? 'text-slate-400 line-through' : ''}`}
              >
                {colunas.map((c, k) => (
                  <td key={k} className={`px-5 py-2.5 ${c.direita ? 'text-right tabular-nums' : ''} ${c.classe || ''}`}>
                    {c.valor(l, i)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {rodape && <tfoot className="border-t-2 border-slate-200 font-semibold">{rodape}</tfoot>}
        </table>
      </div>
    </>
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

export function Etiqueta({ cor = 'cinza', className = '', children }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium no-underline ${CORES[cor]} ${className}`}>{children}</span>
}

export const COR_NIVEL = { atencao: 'amarelo', critico: 'laranja', prejuizo: 'vermelho' }
export const ROTULO_NIVEL = { atencao: 'Atenção', critico: 'Crítico', prejuizo: 'Prejuízo' }

export function Indicador({ rotulo, valor, detalhe, cor = 'text-slate-900' }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{rotulo}</p>
      <p className={`mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl ${cor}`}>{valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-slate-500">{detalhe}</p>}
    </div>
  )
}

/** Trava a rolagem da página por trás (menu ou modal aberto). */
export function useTravarRolagem(ativo) {
  useEffect(() => {
    if (!ativo) return
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = antes
    }
  }, [ativo])
}

export function Modal({ titulo, aberto, aoFechar, children, largo }) {
  useTravarRolagem(aberto)
  useEffect(() => {
    if (!aberto) return
    const tecla = (e) => e.key === 'Escape' && aoFechar?.()
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [aberto, aoFechar])
  if (!aberto) return null
  // Portal: a janela é desenhada direto no <body>, fora de tabelas e botões.
  // No celular ocupa a tela inteira; a partir de 640px vira janela centralizada.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain whitespace-normal bg-slate-900/40 text-left sm:p-10"
      onMouseDown={aoFechar}
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
    >
      <div className={`min-h-dvh w-full min-w-0 max-w-full bg-white shadow-xl sm:min-h-0 sm:rounded-xl ${largo ? 'sm:max-w-5xl' : 'sm:max-w-xl'}`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-100 bg-white/95 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] backdrop-blur sm:rounded-t-xl sm:px-5 sm:pt-3">
          <h2 className="min-w-0 truncate font-semibold text-slate-800">{titulo}</h2>
          <button className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:h-9 sm:w-9" onClick={aoFechar} aria-label="Fechar">
            ×
          </button>
        </div>
        <div className="p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:p-5">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

/** Linha "rótulo …… valor" usada nos detalhamentos de cálculo. */
export function Linha({ rotulo, valor, forte, sub }) {
  return (
    <div className={`flex justify-between gap-4 py-1 ${forte ? 'border-t border-slate-200 pt-2 font-semibold text-slate-900' : 'text-slate-600'}`}>
      <span className="min-w-0">
        {rotulo}
        {sub && <span className="block text-xs text-slate-400">{sub}</span>}
      </span>
      <span className="shrink-0 tabular-nums">{valor}</span>
    </div>
  )
}

/** Botões pequenos de ação dentro de uma linha da tabela (não disparam o clique da linha). */
export function Acoes({ children }) {
  return (
    <div className="flex flex-wrap justify-end gap-1 whitespace-nowrap md:flex-nowrap" onClick={(e) => e.stopPropagation()}>
      {children}
    </div>
  )
}

const ACAO_CORES = {
  normal: 'text-indigo-600 hover:bg-indigo-50 active:bg-indigo-100',
  perigo: 'text-red-600 hover:bg-red-50 active:bg-red-100',
  neutro: 'text-slate-600 hover:bg-slate-100 active:bg-slate-200',
}

export function BotaoAcao({ cor = 'normal', ...props }) {
  return <button type="button" className={`min-h-11 rounded-md px-3 py-2 text-sm font-medium no-underline sm:min-h-0 sm:px-2 sm:py-1 sm:text-xs ${ACAO_CORES[cor]}`} {...props} />
}

export function Alternar({ rotulo, marcado, aoMudar }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-600 sm:min-h-0">
      <input type="checkbox" className="h-5 w-5 accent-indigo-600 sm:h-4 sm:w-4" checked={marcado} onChange={(e) => aoMudar(e.target.checked)} />
      {rotulo}
    </label>
  )
}
