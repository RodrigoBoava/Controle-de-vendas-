// Mensagens prontas para o WhatsApp (envio do pedido e cobrança) com o Pix copia e cola.
import { codigoPix, normalizarChave } from './pix.js'
import { numeroPedido } from './calc/vendas.js'
import { dataFmt, linkWhatsapp, moeda, numero } from './formato.js'

/** Pix copia e cola do valor em aberto de uma venda (null se não houver chave ou saldo). */
export function pixDaVenda(emp, venda, saldo) {
  if (!emp?.pixChave || !(saldo > 0)) return null
  try {
    return codigoPix({
      chave: normalizarChave(emp.pixChave, emp.pixTipo),
      nome: emp.pixNome || emp.titular || emp.razaoSocial || emp.nome,
      cidade: emp.pixCidade || emp.cidade,
      valor: Number(saldo.toFixed(2)),
      txid: `PED${numeroPedido(venda)}`,
    })
  } catch {
    return null
  }
}

/** Link do WhatsApp do cliente com a mensagem (sem telefone, abre para escolher o contato). */
export function linkMensagem(telefone, texto) {
  return `${linkWhatsapp(telefone) || 'https://wa.me/'}?text=${encodeURIComponent(texto)}`
}

/** Mensagem educada de cobrança de uma venda em aberto. */
export function mensagemCobranca({ emp, venda, cliente, saldo, hoje }) {
  const num = numeroPedido(venda)
  const vencida = venda.vencimento && venda.vencimento < hoje
  const pix = pixDaVenda(emp, venda, saldo)
  return [
    `Olá${cliente?.nome ? `, ${cliente.nome}` : ''}! Tudo bem?`,
    `Passando para lembrar do pedido nº ${num} de ${dataFmt(venda.data)} (${moeda(venda.valorTotal, 2)}).`,
    `Valor em aberto: *${moeda(saldo, 2)}*${venda.vencimento ? (vencida ? ` — venceu em ${dataFmt(venda.vencimento)}` : ` — vence em ${dataFmt(venda.vencimento)}`) : ''}.`,
    pix ? `\nPara pagar com Pix, copie o código abaixo e cole no app do banco (Pix copia e cola):\n${pix}` : '',
    '\nSe já pagou, por favor desconsidere e me envie o comprovante. Obrigado!',
    emp?.nome || 'Nobre Embalagens',
  ]
    .filter(Boolean)
    .join('\n')
}

/** Mensagem de envio do pedido (itens, total e Pix). */
export function mensagemPedido({ emp, venda, cliente, itens, produtos, saldo }) {
  const pix = pixDaVenda(emp, venda, saldo)
  return [
    `Olá${cliente?.nome ? `, ${cliente.nome}` : ''}! Segue o pedido nº ${numeroPedido(venda)} da ${emp?.nome || 'Nobre Embalagens'}:`,
    ...itens.map((i) => `• ${numero(i.quantidade, 2)} ${i.unidade === 'un' ? 'un' : 'pct'} ${produtos[i.produtoId]?.nome || ''} — ${moeda(i.valorTotal, 2)}`),
    `Total: ${moeda(venda.valorTotal, 2)}`,
    saldo > 0 && saldo < venda.valorTotal - 0.005 ? `Falta pagar: ${moeda(saldo, 2)}` : '',
    pix ? `\nPix copia e cola (${moeda(saldo, 2)}):\n${pix}` : '',
    emp?.mensagem ? `\n${emp.mensagem}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}
