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

import { documentoValido, formatarDocumento, tipoDocumento } from './formato.js'
describe('CPF e CNPJ', () => {
  it('formata e identifica', () => {
    expect(formatarDocumento('52998224725')).toBe('529.982.247-25')
    expect(tipoDocumento('529.982.247-25')).toBe('CPF')
    expect(formatarDocumento('11222333000181')).toBe('11.222.333/0001-81')
    expect(tipoDocumento('11222333000181')).toBe('CNPJ')
  })
  it('confere dígitos verificadores', () => {
    expect(documentoValido('529.982.247-25')).toBe(true)
    expect(documentoValido('529.982.247-26')).toBe(false)
    expect(documentoValido('11.222.333/0001-81')).toBe(true)
    expect(documentoValido('111.111.111-11')).toBe(false)
  })
})
