// Definição das tabelas e das regras de integridade.
//
// CADASTRO  -> pode ser editado (nunca apagado; use ativo = false).
// HISTÓRICO -> só aceita INSERT. Nada é alterado nem apagado.
//              Correções são feitas com ESTORNO (um novo registro que anula o anterior).

export const CADASTRO = ['fornecedores', 'materias_primas', 'produtos', 'configuracoes', 'clientes']

export const HISTORICO = [
  'compras',
  'compra_itens',
  'fichas_tecnicas',
  'precos_produto',
  'producoes',
  'perdas',
  'movimentos_estoque',
  'estornos',
  'auditoria',
  'vendas',
  'venda_itens',
  'recebimentos',
]

export const TODAS = [...CADASTRO, ...HISTORICO]

export function podeAlterar(tabela) {
  return CADASTRO.includes(tabela)
}
