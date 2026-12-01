import { describe, it, expect } from 'vitest'
import { bancoMemoria } from './bancos.js'
import { carregarEstado, comprasSuspeitas } from './derivados.js'
import * as S from './servicos.js'

async function preparar() {
  const db = bancoMemoria()
  let st = await carregarEstado(db)
  const forn = await S.salvarFornecedor(db, { nome: 'Kambe' })
  const env = await S.salvarMateria(db, st, { nome: 'Envelope', tipo: 'envelope', unidadeBase: 'un', unidadesPorPacote: 250 })
  st = await carregarEstado(db)
  return { db, st, forn, env }
}

describe('tipos de matéria-prima e compras em pacote', () => {
  it('aceita o tipo envelope', async () => {
    const { st, env } = await preparar()
    expect(st.materias_primas.find((m) => m.id === env).tipo).toBe('envelope')
  })

  it('tipo desconhecido vira "outro"', async () => {
    const { db, st } = await preparar()
    const id = await S.salvarMateria(db, st, { nome: 'X', tipo: 'qualquer', unidadeBase: 'un' })
    const st2 = await carregarEstado(db)
    expect(st2.materias_primas.find((m) => m.id === id).tipo).toBe('outro')
  })

  it('pode trocar o tipo entre insumos (não papel) mesmo com compra', async () => {
    const { db, st, forn, env } = await preparar()
    await S.registrarCompra(db, st, { fornecedorId: forn, data: '2026-12-01', itens: [{ materiaId: env, quantidade: 100, unidade: 'pacote', precoUnitario: 49.8 }] })
    let st2 = await carregarEstado(db)
    const m = st2.materias_primas.find((x) => x.id === env)
    await S.salvarMateria(db, st2, { ...m, tipo: 'outro' })
    st2 = await carregarEstado(db)
    expect(st2.materias_primas.find((x) => x.id === env).tipo).toBe('outro')
    await expect(S.salvarMateria(db, st2, { ...m, tipo: 'papel', folhasPorTonelada: 1000, larguraCm: 10, alturaCm: 10 })).rejects.toThrow()
  })

  it('aponta compra lançada em unidades soltas quando o insumo vem em pacote', async () => {
    const { db, st, forn, env } = await preparar()
    await S.registrarCompra(db, st, { fornecedorId: forn, data: '2026-07-31', itens: [{ materiaId: env, quantidade: 100, unidade: 'un', precoUnitario: 49.8 }] })
    let st2 = await carregarEstado(db)
    expect(comprasSuspeitas(st2).map((x) => x.materia.id)).toEqual([env])
    await S.registrarCompra(db, st2, { fornecedorId: forn, data: '2026-08-01', itens: [{ materiaId: env, quantidade: 100, unidade: 'pacote', precoUnitario: 49.8 }] })
    st2 = await carregarEstado(db)
    expect(comprasSuspeitas(st2)).toEqual([])
  })
})
