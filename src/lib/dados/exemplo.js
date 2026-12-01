import { hojeISO } from '../formato.js'
// Dados de EXEMPLO (fictícios) para testar o sistema no modo local.
// Produtos e preços de venda vêm do site da Nobre; custos são inventados.

import { carregarEstado } from './derivados.js'
import * as S from './servicos.js'

export async function carregarExemplo(db) {
  let st = await carregarEstado(db)
  const fPapel = await S.salvarFornecedor(db, { nome: 'Papéis Exemplo Ltda', cidade: 'Sorocaba/SP' })
  const fPlast = await S.salvarFornecedor(db, { nome: 'Plásticos Exemplo', cidade: 'São Paulo/SP' })
  const papel = await S.salvarMateria(db, st, { nome: 'Papel Paraná 80×100 1,5 mm (exemplo)', tipo: 'papel', larguraCm: 80, alturaCm: 100, espessuraMm: 1.5, folhasPorTonelada: 1250, estoqueMinimo: 300 })
  const saco = await S.salvarMateria(db, st, { nome: 'Saco plástico p/ pacote', tipo: 'plastico', unidadeBase: 'un', estoqueMinimo: 200 })

  const base = { categoria: 'caixas', impostosPct: 6, despesasVarPct: 3, fretePorPacote: 1, margemAlvoPct: 35, margemMinimaPct: 30, margemCriticaPct: 15 }
  const redonda = await S.salvarProduto(db, { ...base, nome: 'Caixa Redonda 35cm' })
  const o30 = await S.salvarProduto(db, { ...base, nome: 'Caixa Oitavada Nº30' })
  const o25 = await S.salvarProduto(db, { ...base, nome: 'Caixa Oitavada Nº25' })

  st = await carregarEstado(db)
  await S.registrarCompra(db, st, {
    fornecedorId: fPapel, data: '2026-09-05', numeroNf: '1001', frete: 260,
    itens: [{ materiaId: papel, quantidade: 1, unidade: 't', precoUnitario: 5000 }],
  })
  st = await carregarEstado(db)
  await S.registrarCompra(db, st, {
    fornecedorId: fPlast, data: '2026-09-08', numeroNf: '552', frete: 0,
    itens: [{ materiaId: saco, quantidade: 20, unidade: 'un', fator: 100, precoUnitario: 9 }],
  })

  const custos = [{ tipo: 'custo', categoria: 'energia', valorPorPacote: 0.5 }, { tipo: 'custo', categoria: 'mao_de_obra', valorPorPacote: 2 }]
  const ficha = (ppf) => [{ tipo: 'papel', materiaId: papel, pecasPorFolha: ppf, desperdicioPct: 5 }, { tipo: 'material', materiaId: saco, quantidadePorPacote: 1 }, ...custos]
  st = await carregarEstado(db)
  await S.salvarFicha(db, st, { produtoId: redonda, unidadesPorPacote: 25, itens: ficha(4) })
  await S.salvarFicha(db, st, { produtoId: o30, unidadesPorPacote: 25, itens: ficha(6) })
  await S.salvarFicha(db, st, { produtoId: o25, unidadesPorPacote: 25, itens: ficha(9) })

  st = await carregarEstado(db)
  await S.definirPreco(db, st, { produtoId: redonda, preco: 48, data: '2026-09-10' })
  await S.definirPreco(db, st, { produtoId: o30, preco: 43, data: '2026-09-10' })
  await S.definirPreco(db, st, { produtoId: o25, preco: 40, data: '2026-09-10' })

  st = await carregarEstado(db)
  await S.registrarProducao(db, st, { produtoId: o30, data: '2026-09-15', pacotes: 80, pacotesRefugados: 1 })
  st = await carregarEstado(db)
  await S.registrarProducao(db, st, { produtoId: redonda, data: '2026-09-20', pacotes: 40, perdasExtras: [{ materiaId: papel, quantidade: 6, motivo: 'Corte desalinhado' }] })

  // Papel subiu: novo custo para as próximas produções
  st = await carregarEstado(db)
  await S.registrarCompra(db, st, {
    fornecedorId: fPapel, data: '2026-11-03', numeroNf: '1187', frete: 280,
    itens: [{ materiaId: papel, quantidade: 1, unidade: 't', precoUnitario: 5900, freteValor: 180, freteForma: 't', ipiValor: 0.12, ipiForma: 'kg' }],
  })
  st = await carregarEstado(db)
  await S.registrarProducao(db, st, { produtoId: o25, data: '2026-11-10', pacotes: 60 })

  // Clientes e vendas
  const c1 = await S.salvarCliente(db, { nome: 'Pizzaria Bella Napoli (exemplo)', telefone: '15 99999-0001', cidade: 'Ibiúna' })
  const c2 = await S.salvarCliente(db, { nome: 'Restaurante Sabor da Serra (exemplo)', telefone: '15 99999-0002', cidade: 'Piedade' })
  st = await carregarEstado(db)
  await S.registrarVenda(db, st, { data: '2026-11-12', clienteId: c1, forma: 'pix', pagamento: 'pago', itens: [{ produtoId: o25, quantidade: 20, unidade: 'pacote', precoUnitario: 40 }] })
  st = await carregarEstado(db)
  await S.registrarVenda(db, st, { data: '2026-11-25', clienteId: c2, forma: 'boleto', pagamento: 'a_receber', vencimento: '2026-11-30', itens: [{ produtoId: o30, quantidade: 15, unidade: 'pacote', precoUnitario: 43 }, { produtoId: redonda, quantidade: 10, unidade: 'pacote', precoUnitario: 48 }] })
  st = await carregarEstado(db)
  const v3 = await S.registrarVenda(db, st, { data: hojeISO(), clienteId: c1, forma: 'dinheiro', pagamento: 'a_receber', itens: [{ produtoId: redonda, quantidade: 8, unidade: 'pacote', precoUnitario: 48 }] })
  st = await carregarEstado(db)
  await S.registrarRecebimento(db, st, { vendaId: v3.id, data: hojeISO(), valor: 200, forma: 'dinheiro' })
}
