import { it, expect } from 'vitest'
import { bancoMemoria } from './bancos.js'
import { carregarEstado, alertas, saldoMaterias, custeioProduto } from './derivados.js'
import { carregarExemplo } from './exemplo.js'

it('dados de exemplo carregam e geram alertas após aumento do papel', async () => {
  const db = bancoMemoria()
  await carregarExemplo(db)
  const st = await carregarEstado(db)
  expect(st.produtos.length).toBe(3)
  expect(st.producoes.length).toBe(3)
  expect(Object.values(saldoMaterias(st)).every((s) => s >= 0)).toBe(true)
  // Produções antigas mantêm o custo de setembro
  const set = st.producoes.find((p) => p.data === '2026-09-15')
  const atual = custeioProduto(st, set.produtoId).custoPorPacote
  expect(set.custoPorPacotePrevisto).toBeLessThan(atual)
  expect(alertas(st).some((a) => a.nivel)).toBe(true)
})
