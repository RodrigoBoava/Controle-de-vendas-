import { useState } from 'react'
import { Botao, Campo, Entrada, Modal } from './ui.jsx'

/**
 * Janela de confirmação.
 *  pedirMotivo: exige um motivo (fica registrado no histórico)
 *  palavra: exige digitar uma palavra para confirmar (ações irreversíveis)
 */
export default function Confirmar({ aberto, titulo, mensagem, rotuloBotao = 'Confirmar', perigo = true, pedirMotivo = false, palavra, aoConfirmar, aoFechar }) {
  const [motivo, setMotivo] = useState('')
  const [digitado, setDigitado] = useState('')
  if (!aberto) return null
  const ok = (!pedirMotivo || motivo.trim()) && (!palavra || digitado.trim().toUpperCase() === palavra)

  async function confirmar() {
    try {
      await aoConfirmar(motivo.trim())
      setMotivo('')
      setDigitado('')
      aoFechar()
    } catch {
      // o erro já aparece no aviso vermelho
    }
  }

  return (
    <Modal titulo={titulo} aberto aoFechar={aoFechar}>
      <div className="space-y-4">
        <div className="text-sm text-slate-600">{mensagem}</div>
        {pedirMotivo && (
          <Campo rotulo="Motivo *">
            <Entrada value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus placeholder="Ex.: lançado em duplicidade" />
          </Campo>
        )}
        {palavra && (
          <Campo rotulo={`Digite ${palavra} para confirmar`}>
            <Entrada value={digitado} onChange={(e) => setDigitado(e.target.value)} />
          </Campo>
        )}
        <div className="flex justify-end gap-2">
          <Botao variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante={perigo ? 'perigo' : 'primario'} onClick={confirmar} disabled={!ok}>
            {rotuloBotao}
          </Botao>
        </div>
      </div>
    </Modal>
  )
}
