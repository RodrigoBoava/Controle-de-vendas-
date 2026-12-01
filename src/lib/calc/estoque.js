// Estoque calculado a partir do livro de movimentações (nunca de um saldo editável).
// Cada movimento: { materiaId|produtoId, quantidade (+ entrada / − saída), tipo, estornado }

export function saldos(movimentos, chave = 'materiaId') {
  const s = {}
  for (const m of movimentos) {
    const id = m[chave]
    if (!id) continue
    s[id] = (s[id] || 0) + (Number(m.quantidade) || 0)
  }
  return s
}
