// Gera o PDF do pedido a partir da folha A4 da tela e envia pelo WhatsApp.
// As bibliotecas são carregadas só quando o botão é usado (não pesam no carregamento do app).

const A4_LARGURA_MM = 210
const A4_ALTURA_MM = 297

/** Transforma o elemento (a "folha" do pedido) em um arquivo PDF A4, com quebra de página se precisar. */
export async function gerarPdf(elemento, nomeArquivo) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')])

  const canvas = await html2canvas(elemento, {
    scale: 2, // nitidez
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false,
    windowWidth: 1024, // força o layout de computador (2 colunas) mesmo no celular
    onclone: (doc) => {
      const folha = doc.querySelector('[data-folha-pdf]')
      if (folha) {
        folha.style.boxShadow = 'none'
        folha.style.marginTop = '0'
      }
    },
  })

  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  const pxPorPagina = Math.floor((canvas.width * A4_ALTURA_MM) / A4_LARGURA_MM)

  for (let y = 0, pagina = 0; y < canvas.height; y += pxPorPagina, pagina++) {
    const altura = Math.min(pxPorPagina, canvas.height - y)
    const fatia = document.createElement('canvas')
    fatia.width = canvas.width
    fatia.height = altura
    const ctx = fatia.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, fatia.width, fatia.height)
    ctx.drawImage(canvas, 0, y, canvas.width, altura, 0, 0, canvas.width, altura)

    if (pagina > 0) pdf.addPage()
    pdf.addImage(fatia.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, A4_LARGURA_MM, (altura * A4_LARGURA_MM) / canvas.width)
  }

  const blob = pdf.output('blob')
  return new File([blob], nomeArquivo, { type: 'application/pdf' })
}

/** O aparelho consegue compartilhar arquivos (celular, e alguns navegadores de computador)? */
export function podeCompartilharArquivo(arquivo) {
  return typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [arquivo] })
}

/** Baixa o arquivo no aparelho. */
export function baixarArquivo(arquivo) {
  const url = URL.createObjectURL(arquivo)
  const a = document.createElement('a')
  a.href = url
  a.download = arquivo.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Nome de arquivo seguro (sem barras, acentos estranhos etc.). */
export function nomeArquivoPdf(texto) {
  return `${texto.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s.-]/g, '').replace(/\s+/g, ' ').trim()}.pdf`
}