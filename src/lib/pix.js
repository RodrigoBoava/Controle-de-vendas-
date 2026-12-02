// Pix "copia e cola" (BR Code estático), no padrão EMV do Banco Central.
// Gera o texto que vira o QR Code: o cliente lê no app do banco e o valor já vem preenchido.

const campo = (id, valor) => `${id}${String(valor.length).padStart(2, '0')}${valor}`

/** Tira acentos e caracteres fora do padrão (os bancos recusam nome/cidade com acento). */
const limpar = (t, max) =>
  String(t || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 .,-]/g, '')
    .trim()
    .slice(0, max)

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), exigido no fim do código. */
export function crc16(texto) {
  let crc = 0xffff
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

/**
 * Normaliza a chave Pix: telefone vira +55DDDNUMERO, CPF/CNPJ só números,
 * e-mail em minúsculas, chave aleatória como está.
 */
export function normalizarChave(chave, tipo) {
  const c = String(chave || '').trim()
  if (tipo === 'telefone') {
    let n = c.replace(/\D/g, '')
    if (!n.startsWith('55')) n = `55${n}`
    return `+${n}`
  }
  if (tipo === 'cpf' || tipo === 'cnpj') return c.replace(/\D/g, '')
  if (tipo === 'email') return c.toLowerCase()
  return c
}

/**
 * Monta o código Pix.
 * { chave, nome, cidade, valor?, txid?, descricao? }
 */
export function codigoPix({ chave, nome, cidade, valor, txid = '***', descricao = '' }) {
  if (!chave) throw new Error('Cadastre a chave Pix em Dados da empresa.')
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', chave) + (descricao ? campo('02', limpar(descricao, 40)) : '')
  const id = limpar(txid, 25).replace(/[^A-Za-z0-9]/g, '') || '***'
  const corpo =
    campo('00', '01') +
    campo('26', conta) +
    campo('52', '0000') +
    campo('53', '986') +
    (Number(valor) > 0 ? campo('54', Number(valor).toFixed(2)) : '') +
    campo('58', 'BR') +
    campo('59', limpar(nome, 25) || 'RECEBEDOR') +
    campo('60', limpar(cidade, 15) || 'BRASIL') +
    campo('62', campo('05', id === '' ? '***' : id)) +
    '6304'
  return corpo + crc16(corpo)
}
