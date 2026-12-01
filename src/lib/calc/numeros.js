// Utilitários numéricos.
// Regra do sistema: os cálculos usam precisão total; o arredondamento
// acontece só na exibição ou ao gravar um "retrato" (snapshot) de custos.

export function arred(valor, casas = 2) {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return valor
  const f = 10 ** casas
  // Number.EPSILON evita erros como 1.005 -> 1.00
  return Math.round((valor + Math.sign(valor) * Number.EPSILON) * f) / f
}

/** Divisão segura: retorna null quando o divisor é zero. */
export function div(a, b) {
  if (!b) return null
  return a / b
}

/** Converte percentual "humano" (ex.: 12.5) em fração (0.125). */
export const pct = (p) => (Number(p) || 0) / 100

/** Variação percentual de `antes` para `depois` (ex.: 10 -> 11 = 10). */
export function variacaoPct(antes, depois) {
  if (!antes) return null
  return ((depois - antes) / antes) * 100
}

export function soma(lista, fn = (x) => x) {
  return lista.reduce((acc, item) => acc + (Number(fn(item)) || 0), 0)
}

export const num = (v) => {
  if (typeof v === 'string') v = v.replace(',', '.')
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}
