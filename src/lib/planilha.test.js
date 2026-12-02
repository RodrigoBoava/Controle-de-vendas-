import { describe, it, expect } from 'vitest'
import { gerarCsv } from './planilha.js'

describe('planilha (CSV para Excel)', () => {
  it('usa ; e vírgula decimal, protege textos com ; e aspas', () => {
    const csv = gerarCsv([{ a: 'Caixa; redonda', b: 1152.5, c: 'diz "oi"' }], [
      { titulo: 'Produto', valor: (l) => l.a },
      { titulo: 'Valor', valor: (l) => l.b },
      { titulo: 'Obs', valor: (l) => l.c },
    ])
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv.slice(1).split('\r\n')).toEqual(['Produto;Valor;Obs', '"Caixa; redonda";1152,5;"diz ""oi"""'])
  })
})
