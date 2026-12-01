// Ações Editar / Excluir / Arquivar para fornecedores, matérias-primas e produtos.
import { useState } from 'react'
import { useDados } from '../lib/dados/contexto.jsx'
import { definirAtivo, excluirCadastro, usosDoCadastro } from '../lib/dados/servicos.js'
import { Acoes, BotaoAcao } from './ui.jsx'
import Confirmar from './Confirmar.jsx'

export default function AcoesCadastro({ tabela, item, aoEditar }) {
  const { state, executar } = useDados()
  const [confirmar, setConfirmar] = useState(null)
  const usos = usosDoCadastro(state, tabela, item.id)
  const arquivado = item.ativo === false

  return (
    <Acoes>
      <BotaoAcao onClick={() => aoEditar(item)}>Editar</BotaoAcao>
      {arquivado ? (
        <BotaoAcao cor="neutro" onClick={() => executar((db) => definirAtivo(db, tabela, item.id, true), `"${item.nome}" reativado.`)}>
          Reativar
        </BotaoAcao>
      ) : usos.length ? (
        <BotaoAcao cor="neutro" onClick={() => setConfirmar('arquivar')}>
          Arquivar
        </BotaoAcao>
      ) : (
        <BotaoAcao cor="perigo" onClick={() => setConfirmar('excluir')}>
          Excluir
        </BotaoAcao>
      )}
      <Confirmar
        aberto={confirmar === 'excluir'}
        titulo={`Excluir "${item.nome}"?`}
        mensagem="Este cadastro nunca foi usado em compras, fichas ou produções, então será apagado de vez."
        rotuloBotao="Excluir"
        aoConfirmar={() => executar((db, st) => excluirCadastro(db, st, tabela, item.id), `"${item.nome}" excluído.`)}
        aoFechar={() => setConfirmar(null)}
      />
      <Confirmar
        aberto={confirmar === 'arquivar'}
        titulo={`Arquivar "${item.nome}"?`}
        perigo={false}
        mensagem={
          <>
            <p>
              Já está em uso ({usos.join(', ')}), por isso não pode ser apagado: os valores antigos perderiam a origem.
            </p>
            <p className="mt-2">Arquivado, ele some das listas e das opções de seleção, mas o histórico continua correto. Dá para reativar quando quiser.</p>
          </>
        }
        rotuloBotao="Arquivar"
        aoConfirmar={() => executar((db) => definirAtivo(db, tabela, item.id, false), `"${item.nome}" arquivado.`)}
        aoFechar={() => setConfirmar(null)}
      />
    </Acoes>
  )
}
