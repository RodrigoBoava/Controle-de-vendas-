// Ações Editar / Arquivar / Reativar / Excluir para fornecedores, matérias-primas e produtos.
import { useState } from 'react'
import { useDados } from '../lib/dados/contexto.jsx'
import { definirAtivo, excluirCadastro, excluirCadastroUsado, usosDoCadastro } from '../lib/dados/servicos.js'
import { saldoMaterias, saldoProdutos } from '../lib/dados/derivados.js'
import { numero } from '../lib/formato.js'
import { Acoes, BotaoAcao } from './ui.jsx'
import Confirmar from './Confirmar.jsx'

export default function AcoesCadastro({ tabela, item, aoEditar }) {
  const { state, executar } = useDados()
  const [confirmar, setConfirmar] = useState(null)
  const usos = usosDoCadastro(state, tabela, item.id)
  const arquivado = item.ativo === false
  const saldo = tabela === 'materias_primas' ? saldoMaterias(state)[item.id] || 0 : tabela === 'produtos' ? saldoProdutos(state)[item.id] || 0 : 0

  return (
    <Acoes>
      <BotaoAcao onClick={() => aoEditar(item)}>Editar</BotaoAcao>
      {arquivado ? (
        <BotaoAcao cor="neutro" onClick={() => executar((db) => definirAtivo(db, tabela, item.id, true), `"${item.nome}" reativado.`)}>
          Reativar
        </BotaoAcao>
      ) : (
        usos.length > 0 && (
          <BotaoAcao cor="neutro" onClick={() => setConfirmar('arquivar')}>
            Arquivar
          </BotaoAcao>
        )
      )}
      <BotaoAcao cor="perigo" onClick={() => setConfirmar(usos.length ? 'excluirUsado' : 'excluir')}>
        Excluir
      </BotaoAcao>

      <Confirmar
        aberto={confirmar === 'excluir'}
        titulo={`Excluir "${item.nome}"?`}
        mensagem="Este cadastro nunca foi usado em compras, fichas ou produções, então será apagado de vez."
        rotuloBotao="Excluir"
        aoConfirmar={() => executar((db, st) => excluirCadastro(db, st, tabela, item.id), `"${item.nome}" excluído.`)}
        aoFechar={() => setConfirmar(null)}
      />
      <Confirmar
        aberto={confirmar === 'excluirUsado'}
        titulo={`Excluir "${item.nome}"?`}
        mensagem={
          <>
            <p>Ele some de todas as telas, inclusive da lista de arquivados, e não pode mais ser escolhido.</p>
            <p className="mt-2">
              Como já foi usado ({usos.join(', ')}), o registro continua guardado só para o histórico: compras e custos antigos não mudam.
            </p>
            {saldo !== 0 && (
              <p className="mt-2 font-medium text-red-700">
                Atenção: ainda há {numero(saldo)} em estoque. Esse saldo deixa de aparecer. Se ele não existe de verdade, faça antes um ajuste de estoque.
              </p>
            )}
          </>
        }
        rotuloBotao="Excluir"
        aoConfirmar={() => executar((db) => excluirCadastroUsado(db, tabela, item.id), `"${item.nome}" excluído.`)}
        aoFechar={() => setConfirmar(null)}
      />
      <Confirmar
        aberto={confirmar === 'arquivar'}
        titulo={`Arquivar "${item.nome}"?`}
        perigo={false}
        mensagem={<p>Arquivado, ele some das listas e das opções de seleção, mas o histórico continua correto. Dá para reativar quando quiser.</p>}
        rotuloBotao="Arquivar"
        aoConfirmar={() => executar((db) => definirAtivo(db, tabela, item.id, false), `"${item.nome}" arquivado.`)}
        aoFechar={() => setConfirmar(null)}
      />
    </Acoes>
  )
}
