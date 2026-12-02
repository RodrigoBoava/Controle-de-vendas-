import { describe, it, expect } from 'vitest'
import { codigoPix, crc16, normalizarChave } from './pix.js'

describe('Pix copia e cola', () => {
  it('reproduz o exemplo do manual do Banco Central (CRC 1D3D)', () => {
    const esperado = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D'
    expect(codigoPix({ chave: '123e4567-e12b-12d1-a456-426655440000', nome: 'Fulano de Tal', cidade: 'BRASILIA' })).toBe(esperado)
  })
  it('inclui o valor e calcula o CRC do código inteiro', () => {
    const c = codigoPix({ chave: '12345678000199', nome: 'Nobre Embalagens', cidade: 'Ibiúna', valor: 1152, txid: 'VENDA001' })
    expect(c).toContain('54071152.00')
    expect(c).toContain('6006Ibiuna')
    expect(c).toContain('0508VENDA001')
    expect(c.slice(-4)).toBe(crc16(c.slice(0, -4)))
  })
  it('normaliza as chaves', () => {
    expect(normalizarChave('(15) 99999-0000', 'telefone')).toBe('+5515999990000')
    expect(normalizarChave('12.345.678/0001-99', 'cnpj')).toBe('12345678000199')
    expect(normalizarChave('Contato@Nobre.com', 'email')).toBe('contato@nobre.com')
  })
})

describe('Pix com chave CPF', () => {
  it('usa só os números do CPF e o nome do titular sem acento', () => {
    const c = codigoPix({ chave: normalizarChave('529.982.247-25', 'cpf'), nome: 'Márcia Exemplo da Silva', cidade: 'Ibiúna', valor: 10 })
    expect(c).toContain('011152998224725')
    expect(c).toContain('5923Marcia Exemplo da Silva')
    expect(c.slice(-4)).toBe(crc16(c.slice(0, -4)))
  })
})
