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

/** "CPF" (11 dígitos) ou "CNPJ" (14 dígitos). */
export function tipoDocumento(doc) {
  const n = String(doc || '').replace(/\D/g, '')
  return n.length === 11 ? 'CPF' : n.length === 14 ? 'CNPJ' : 'CPF/CNPJ'
}

/** Formata 11 dígitos como 000.000.000-00 e 14 como 00.000.000/0000-00. */
export function formatarDocumento(doc) {
  const n = String(doc || '').replace(/\D/g, '')
  if (n.length === 11) return n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (n.length === 14) return n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return String(doc || '')
}

/** Confere os dígitos verificadores de um CPF ou CNPJ. */
export function documentoValido(doc) {
  const n = String(doc || '').replace(/\D/g, '')
  if (/^(\d)\1+$/.test(n)) return false
  const dv = (base, pesos) => {
    const s = pesos.reduce((t, p, i) => t + Number(base[i]) * p, 0) % 11
    return s < 2 ? 0 : 11 - s
  }
  if (n.length === 11) {
    const d1 = dv(n, [10, 9, 8, 7, 6, 5, 4, 3, 2])
    const d2 = dv(n, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2])
    return d1 === Number(n[9]) && d2 === Number(n[10])
  }
  if (n.length === 14) {
    const d1 = dv(n, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
    const d2 = dv(n, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
    return d1 === Number(n[12]) && d2 === Number(n[13])
  }
  return false
}
