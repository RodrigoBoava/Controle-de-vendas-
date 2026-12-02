// Tipos de matéria-prima (uma lista só, usada no cadastro, nas compras e nos filtros).
// "papel" tem regras próprias (peso, folhas/discos por tonelada); os demais são contados
// na unidade escolhida (un, kg, m, L) e podem vir em pacote.

export const TIPOS_MATERIA = [
  { value: 'papel', label: 'Papel (folhas ou discos)', curto: 'Papel', cor: 'azul' },
  { value: 'envelope', label: 'Envelope', curto: 'Envelope', cor: 'verde' },
  { value: 'plastico', label: 'Plástico / saco', curto: 'Plástico', cor: 'amarelo' },
  { value: 'tinta', label: 'Tinta', curto: 'Tinta', cor: 'laranja' },
  { value: 'cola', label: 'Cola / adesivo', curto: 'Cola', cor: 'cinza' },
  { value: 'etiqueta', label: 'Etiqueta / rótulo', curto: 'Etiqueta', cor: 'cinza' },
  { value: 'suporte', label: 'Suporte / mesinha', curto: 'Suporte', cor: 'laranja' },
  { value: 'caixa', label: 'Caixa / embalagem de transporte', curto: 'Caixa', cor: 'cinza' },
  { value: 'outro', label: 'Outro insumo', curto: 'Outro', cor: 'cinza' },
]

const POR_VALOR = Object.fromEntries(TIPOS_MATERIA.map((t) => [t.value, t]))

export const VALORES_TIPO = TIPOS_MATERIA.map((t) => t.value)
export const tipoInfo = (v) => POR_VALOR[v] || { value: v, label: v, curto: v, cor: 'cinza' }
