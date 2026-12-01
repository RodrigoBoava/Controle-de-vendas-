// Formatação pt-BR para exibição. (Os cálculos nunca usam valores formatados.)

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function moeda(v, casas) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  if (casas) return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: casas, maximumFractionDigits: casas }).format(v)
  // Valores pequenos (custo por folha, por unidade) mostram 4 casas.
  if (Math.abs(v) > 0 && Math.abs(v) < 1) return moeda(v, 4)
  return brl.format(v)
}

export function numero(v, casas = 2) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas }).format(v)
}

export function pctFmt(v, casas = 1) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  return `${numero(v, casas)}%`
}

export function variacaoFmt(v) {
  if (v === null || v === undefined) return '—'
  return `${v > 0 ? '+' : ''}${numero(v, 1)}%`
}

export function dataFmt(d) {
  if (!d) return '—'
  const s = String(d).slice(0, 10)
  const [a, m, dia] = s.split('-')
  return `${dia}/${m}/${a}`
}

export function dataHoraFmt(d) {
  if (!d) return '—'
  return new Date(d).toLocaleString('pt-BR')
}

export const hojeISO = () => {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}

export const UNIDADES = { folha: 'folhas', disco: 'discos', kg: 'kg', un: 'un', m: 'm', l: 'L', pacote: 'pacotes', t: 't' }
export const unidadeFmt = (u) => UNIDADES[u] || u

/**
 * Converte o que foi digitado para número no formato do JavaScript (ponto decimal).
 * Aceita "26,30", "26.30", "4.980,00" e "4980". Devolve texto ('' quando vazio).
 */
export function normalizarNumero(texto) {
  let t = String(texto ?? '').replace(/\s/g, '').replace(/[^\d,.-]/g, '')
  if (!t) return ''
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.').replace(/,/g, '')
  const negativo = t.startsWith('-')
  t = t.replace(/-/g, '')
  const [inteiro, ...resto] = t.split('.')
  t = resto.length ? `${inteiro}.${resto.join('')}` : inteiro
  return (negativo ? '-' : '') + t
}

/** Link do WhatsApp a partir do telefone (assume Brasil quando vier sem o 55). */
export function linkWhatsapp(telefone) {
  let n = String(telefone || '').replace(/\D/g, '')
  if (n.length < 10) return null
  if (!n.startsWith('55')) n = `55${n}`
  return `https://wa.me/${n}`
}
