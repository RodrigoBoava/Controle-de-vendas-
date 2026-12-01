import { describe, it, expect } from 'vitest'
import { normalizarNumero } from './formato.js'

describe('normalizarNumero (teclado brasileiro do iPhone)', () => {
  it.each([
    ['26,30', '26.30'],
    ['26.30', '26.30'],
    ['4.980,00', '4980.00'],
    ['4980', '4980'],
    ['1.234.567,89', '1234567.89'],
    ['0,5', '0.5'],
    [',5', '.5'],
    ['26,', '26.'],
    ['-3,5', '-3.5'],
    ['R$ 48,00', '48.00'],
    ['', ''],
    [null, ''],
  ])('%s → %s', (entrada, saida) => {
    expect(normalizarNumero(entrada)).toBe(saida)
    if (saida && saida !== '.') expect(Number.isNaN(Number(normalizarNumero(entrada)))).toBe(false)
  })
})
