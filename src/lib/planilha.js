// Exporta tabelas para o Excel (CSV no padrão brasileiro: ";" entre colunas e vírgula decimal).
// O BOM no início faz o Excel reconhecer acentos (UTF-8).

const celula = (v) => {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number') return Number.isFinite(v) ? String(Math.round(v * 10000) / 10000).replace('.', ',') : ''
  const t = String(v)
  return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

/** colunas: [{ titulo, valor: (linha) => any }] */
export function gerarCsv(linhas, colunas) {
  const cab = colunas.map((c) => celula(c.titulo)).join(';')
  const corpo = linhas.map((l) => colunas.map((c) => celula(c.valor(l))).join(';'))
  return '﻿' + [cab, ...corpo].join('\r\n')
}

/** Baixa o arquivo no navegador (no iPhone abre a opção de salvar/compartilhar). */
export function baixarArquivo(nome, conteudo, tipo = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
