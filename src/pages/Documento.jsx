import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { useDados } from '../lib/dados/contexto.jsx'
import { dadosEmpresa } from '../lib/dados/servicos.js'
import { financeiroVendas, porId, situacao } from '../lib/dados/derivados.js'
import { numeroPedido, rotuloForma, STATUS } from '../lib/calc/vendas.js'
import { dataFmt, formatarDocumento, moeda, numero, tipoDocumento } from '../lib/formato.js'
import { linkMensagem, mensagemPedido, pixDaVenda } from '../lib/cobranca.js'
import { Botao } from '../components/ui.jsx'
import { baixarArquivo, gerarPdf, nomeArquivoPdf, podeCompartilharArquivo } from '../lib/pdfPedido.js'

function Linha({ rotulo, valor, forte, cor = '' }) {
  return (
    <div className={`flex justify-between gap-6 py-0.5 ${forte ? 'border-t border-slate-300 pt-1.5 text-base font-bold text-slate-900' : 'text-slate-600'} ${cor}`}>
      <span>{rotulo}</span>
      <span className="tabular-nums">{valor}</span>
    </div>
  )
}

export default function Documento() {
  const { id } = useParams()
  const { state } = useDados()
  const [qr, setQr] = useState('')
  const [copiado, setCopiado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [pdfPronto, setPdfPronto] = useState(null) // usado quando o navegador exige um 2º toque para compartilhar
  const [aviso, setAviso] = useState('')
  const folhaRef = useRef(null)

  const venda = state.vendas.find((v) => v.id === id)
  const emp = dadosEmpresa(state)
  const fin = venda ? financeiroVendas(state)[venda.id] : null
  const saldo = fin ? Number(fin.saldo.toFixed(2)) : 0
  const num = venda ? numeroPedido(venda) : ''

  const pix = venda ? pixDaVenda(emp, venda, saldo) : null

  useEffect(() => {
    if (!pix) return
    let vivo = true
    QRCode.toString(pix, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0f172a', light: '#ffffff' } }).then((svg) => vivo && setQr(svg))
    return () => {
      vivo = false
    }
  }, [pix])

  // Título da aba = nome do arquivo ao salvar em PDF
  useEffect(() => {
    if (!venda) return
    const antes = document.title
    document.title = `Pedido ${num} - ${emp.nome}`
    return () => {
      document.title = antes
    }
  }, [venda, num, emp.nome])

  if (!venda) {
    return (
      <div className="p-8 text-center text-slate-600">
        Venda não encontrada. <Link to="/vendas" className="text-indigo-600 underline">Voltar para Vendas</Link>
      </div>
    )
  }

  const cliente = state.clientes.find((c) => c.id === venda.clienteId) || {}
  const produtos = porId(state.produtos)
  const itens = state.venda_itens.filter((i) => i.vendaId === venda.id)
  const sit = situacao(state, 'vendas', venda.id)
  const st = STATUS[fin.status]
  const endereco = [emp.endereco, [emp.cidade, emp.uf].filter(Boolean).join('/'), emp.cep && `CEP ${emp.cep}`].filter(Boolean).join(' · ')

  async function copiarPix() {
    try {
      await navigator.clipboard.writeText(pix)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2500)
    } catch {
      window.prompt('Copie o código Pix:', pix)
    }
  }

  const textoWhats = mensagemPedido({ emp, venda, cliente, itens, produtos, saldo })
  const linkEnvio = linkMensagem(cliente.telefone, textoWhats)
  const nomePdf = nomeArquivoPdf(`Pedido ${num} - ${emp.nome}`)

  async function compartilhar(arquivo) {
    try {
      await navigator.share({ files: [arquivo], title: `Pedido ${num}`, text: textoWhats })
      setPdfPronto(null)
      setAviso('')
    } catch (e) {
      if (e?.name === 'AbortError') return // usuário fechou a janela de compartilhar
      if (e?.name === 'NotAllowedError') {
        // Demorou para gerar e o navegador perdeu o "toque": pede um 2º toque com o PDF já pronto
        setPdfPronto(arquivo)
        return
      }
      throw e
    }
  }

  async function enviarWhatsapp() {
    if (enviando) return
    setAviso('')
    const teste = new File([''], 'teste.pdf', { type: 'application/pdf' })
    const celular = podeCompartilharArquivo(teste)

    // No computador: abre o WhatsApp já (antes de gerar, para o navegador não bloquear a janela)
    if (!celular) window.open(linkEnvio, '_blank', 'noopener')

    setEnviando(true)
    try {
      const arquivo = await gerarPdf(folhaRef.current, nomePdf)
      if (celular) {
        await compartilhar(arquivo)
      } else {
        baixarArquivo(arquivo)
        setAviso(`O PDF "${nomePdf}" foi baixado. No WhatsApp que abriu, clique no clipe (📎) › Documento e anexe o arquivo.`)
      }
    } catch (e) {
      console.error(e)
      setAviso('Não consegui gerar o PDF. Use "Imprimir / salvar PDF" e anexe o arquivo no WhatsApp.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="min-h-dvh bg-slate-100 pb-[calc(2rem+env(safe-area-inset-bottom))] print:bg-white print:p-0">
      {/* Barra de ações (não sai na impressão) */}
      <div className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 px-3 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center gap-2">
          <Link to="/vendas" className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 sm:min-h-9">
            ‹ Vendas
          </Link>
          <div className="ml-auto flex flex-wrap gap-2">
            <Botao variante="secundario" onClick={() => window.print()}>
              Imprimir / salvar PDF
            </Botao>
            {pix && (
              <Botao variante="secundario" onClick={copiarPix}>
                {copiado ? 'Pix copiado ✓' : 'Copiar Pix'}
              </Botao>
            )}
            {pdfPronto ? (
              <button type="button" onClick={() => compartilhar(pdfPronto)} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700 sm:min-h-9">
                PDF pronto: toque para enviar
              </button>
            ) : (
              <button type="button" onClick={enviarWhatsapp} disabled={enviando} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60 sm:min-h-9">
                {enviando ? 'Gerando PDF…' : 'Enviar PDF no WhatsApp'}
              </button>
            )}
            <a href={linkEnvio} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-lg px-3 text-sm font-medium text-emerald-700 hover:bg-emerald-50 sm:min-h-9" title="Envia só a mensagem com os itens e o Pix, sem o PDF">
              Só texto
            </a>
          </div>
        </div>
        {aviso && <p className="mx-auto mt-2 max-w-[210mm] rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800">{aviso}</p>}
        {!emp.pixChave && (
          <p className="mx-auto mt-2 max-w-[210mm] rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
            Sem chave Pix cadastrada: o pedido sai sem QR Code. <Link to="/empresa" className="font-medium underline">Cadastrar em Dados da empresa</Link>
          </p>
        )}
      </div>

      {/* Folha A4 */}
      <article ref={folhaRef} data-folha-pdf className="mx-auto mt-3 max-w-[210mm] bg-white p-5 text-[13px] leading-snug text-slate-800 shadow-sm sm:mt-6 sm:p-10 print:mt-0 print:max-w-none print:p-0 print:shadow-none">
        {sit !== 'ativa' && <p className="mb-4 rounded bg-red-50 p-2 text-center font-semibold text-red-700">VENDA {sit === 'corrigida' ? 'CORRIGIDA (existe uma versão mais nova)' : 'CANCELADA'}</p>}

        <header className="flex flex-col gap-4 border-b-2 border-[#1e3a5f] pb-4 sm:flex-row sm:items-center sm:justify-between print:flex-row print:items-center print:justify-between">
          <div className="flex items-center gap-4">
            <img src="/logo.webp" alt={emp.nome} className="h-20 w-auto sm:h-24" />
            <div className="text-xs text-slate-600">
              <p className="text-base font-bold text-[#1e3a5f]">{emp.nome}</p>
              {emp.titular && emp.titular !== emp.nome && <p className="font-medium text-slate-700">{emp.titular}</p>}
              {emp.cnpj && (
                <p>
                  {tipoDocumento(emp.cnpj)} {formatarDocumento(emp.cnpj)}
                  {emp.inscricaoEstadual && ` · IE ${emp.inscricaoEstadual}`}
                </p>
              )}
              {endereco && <p>{endereco}</p>}
              {(emp.telefone || emp.email) && <p>{[emp.telefone, emp.email].filter(Boolean).join(' · ')}</p>}
            </div>
          </div>
          <div className="text-left sm:text-right print:text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Pedido de venda</p>
            <p className="whitespace-nowrap text-2xl font-bold text-[#1e3a5f]">Nº {num}</p>
            <p className="text-xs text-slate-600">Emitido em {dataFmt(venda.data)}</p>
          </div>
        </header>

        <section className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2">
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Cliente</p>
            <p className="text-sm font-semibold text-slate-900">{cliente.nome || '—'}</p>
            {cliente.documento && <p>CNPJ/CPF {cliente.documento}</p>}
            {(cliente.endereco || cliente.cidade) && <p>{[cliente.endereco, cliente.cidade].filter(Boolean).join(' · ')}</p>}
            {cliente.telefone && <p>{cliente.telefone}</p>}
          </div>
          <div className="sm:text-right print:text-right">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Pagamento</p>
            <p>
              Forma: <strong>{rotuloForma(venda.formaPagamento)}</strong>
            </p>
            {venda.vencimento && fin.status !== 'pago' && (
              <p>
                Vencimento: <strong>{dataFmt(venda.vencimento)}</strong>
              </p>
            )}
            <p className="mt-1">
              <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase ${fin.status === 'pago' ? 'border-emerald-600 text-emerald-700' : fin.status === 'vencido' ? 'border-red-600 text-red-700' : 'border-[#1e3a5f] text-[#1e3a5f]'}`}>{st?.rotulo}</span>
            </p>
          </div>
        </section>

        {/* Itens */}
        <table className="mt-6 w-full border-collapse text-[13px]">
          <thead>
            <tr className="bg-[#1e3a5f] text-left text-[11px] uppercase tracking-wider text-white print:bg-[#1e3a5f]">
              <th className="px-2 py-2 font-semibold">Produto</th>
              <th className="px-2 py-2 text-right font-semibold">Qtd.</th>
              <th className="hidden px-2 py-2 text-right font-semibold sm:table-cell print:table-cell">Preço unit.</th>
              <th className="px-2 py-2 text-right font-semibold">Total</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((i, k) => (
              <tr key={i.id} className={k % 2 ? 'bg-slate-50' : ''}>
                <td className="px-2 py-2">
                  {produtos[i.produtoId]?.nome || '—'}
                  {i.unidadesPorPacote && i.unidade === 'pacote' && <span className="block text-[11px] text-slate-500">{numero(i.quantidadePacotes * i.unidadesPorPacote, 0)} unidades</span>}
                  <span className="block text-[11px] text-slate-500 sm:hidden print:hidden">{moeda(i.precoUnitario, 2)} / {i.unidade === 'un' ? 'un' : 'pct'}</span>
                </td>
                <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                  {numero(i.quantidade, 2)} {i.unidade === 'un' ? 'un' : 'pct'}
                </td>
                <td className="hidden whitespace-nowrap px-2 py-2 text-right tabular-nums sm:table-cell print:table-cell">{moeda(i.precoUnitario, 2)}</td>
                <td className="whitespace-nowrap px-2 py-2 text-right font-medium tabular-nums">{moeda(i.valorTotal, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-[1fr_260px] print:grid-cols-[1fr_260px]">
          {/* Pix */}
          <div className="order-2 sm:order-1 print:order-1">
            {pix ? (
              <div className="flex flex-col items-center gap-4 rounded-xl border-2 border-[#1e3a5f] p-4 sm:flex-row sm:items-start print:flex-row print:items-start" style={{ breakInside: 'avoid' }}>
                <div className="h-36 w-36 shrink-0" dangerouslySetInnerHTML={{ __html: qr }} aria-label="QR Code Pix" />
                <div className="min-w-0 text-xs">
                  <p className="text-sm font-bold text-[#1e3a5f]">Pague com Pix</p>
                  <p className="mt-0.5">
                    Valor: <strong className="text-sm">{moeda(saldo, 2)}</strong>
                  </p>
                  <p className="mt-1 text-slate-600">Abra o app do seu banco, escolha Pix › Ler QR Code, ou use o Pix copia e cola abaixo.</p>
                  <p className="mt-1 text-slate-600">
                    Chave ({emp.pixTipo === 'aleatoria' ? 'aleatória' : emp.pixTipo === 'cpf' || emp.pixTipo === 'cnpj' ? emp.pixTipo.toUpperCase() : emp.pixTipo}): <strong className="break-all">{emp.pixTipo === 'cpf' || emp.pixTipo === 'cnpj' ? formatarDocumento(emp.pixChave) : emp.pixChave}</strong>
                  </p>
                  <p className="mt-1 text-slate-600">Favorecido: {emp.pixNome || emp.titular}</p>
                  <p className="mt-2 break-all rounded bg-slate-100 p-2 font-mono text-[10px] leading-tight text-slate-700">{pix}</p>
                </div>
              </div>
            ) : fin.status === 'pago' ? (
              <div className="rounded-xl border-2 border-emerald-600 p-4 text-center text-emerald-700" style={{ breakInside: 'avoid' }}>
                <p className="text-lg font-bold">PAGO</p>
                <p className="text-xs">
                  {fin.recebimentos.map((r) => `${dataFmt(r.data)} · ${rotuloForma(r.forma)} · ${moeda(r.valor, 2)}`).join(' | ')}
                </p>
              </div>
            ) : null}
          </div>

          {/* Totais */}
          <div className="order-1 text-sm sm:order-2 print:order-2">
            <Linha rotulo="Produtos" valor={moeda(venda.valorProdutos, 2)} />
            {venda.desconto > 0 && <Linha rotulo="Desconto" valor={`− ${moeda(venda.desconto, 2)}`} />}
            {venda.frete > 0 && <Linha rotulo="Frete" valor={moeda(venda.frete, 2)} />}
            <Linha forte rotulo="Total" valor={moeda(venda.valorTotal, 2)} />
            {fin.recebido > 0.005 && <Linha rotulo="Já pago" valor={`− ${moeda(fin.recebido, 2)}`} cor="text-emerald-700" />}
            {fin.recebido > 0.005 && saldo > 0 && <Linha forte rotulo="A pagar" valor={moeda(saldo, 2)} />}
          </div>
        </section>

        {venda.observacao && <p className="mt-5 text-xs text-slate-600">Observação: {venda.observacao}</p>}

        <footer className="mt-8 border-t border-slate-200 pt-3 text-center text-[11px] text-slate-500">
          {emp.mensagem && <p className="mb-1 text-sm font-medium text-[#1e3a5f]">{emp.mensagem}</p>}
          <p>Documento sem valor fiscal · Pedido de venda / recibo · {emp.nome}</p>
        </footer>
      </article>
    </div>
  )
}