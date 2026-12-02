import { useState } from 'react'
import { useDados } from '../lib/dados/contexto.jsx'
import { dadosEmpresa, salvarEmpresa } from '../lib/dados/servicos.js'
import { codigoPix, normalizarChave } from '../lib/pix.js'
import { Botao, Campo, Card, Entrada, Pagina, Selecao } from '../components/ui.jsx'
import { documentoValido, formatarDocumento, tipoDocumento } from '../lib/formato.js'

const TIPOS_CHAVE = [
  { value: 'cpf', label: 'CPF' },
  { value: 'cnpj', label: 'CNPJ' },
  { value: 'telefone', label: 'Telefone' },
  { value: 'email', label: 'E-mail' },
  { value: 'aleatoria', label: 'Chave aleatória' },
]

export default function Empresa() {
  const { state, executar } = useDados()
  const [f, setF] = useState(() => dadosEmpresa(state))
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  let testePix = null
  try {
    if (f.pixChave) testePix = codigoPix({ chave: normalizarChave(f.pixChave, f.pixTipo), nome: f.pixNome || f.razaoSocial || f.nomeFantasia, cidade: f.pixCidade || f.cidade, valor: 1 })
  } catch {
    testePix = null
  }

  return (
    <Pagina titulo="Dados da empresa" descricao="Aparecem no cabeçalho dos pedidos de venda que você envia aos clientes, junto com o QR Code Pix.">
      <Card titulo="Empresa">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
          <Campo rotulo="Nome da empresa (em destaque) *" className="sm:col-span-3">
            <Entrada value={f.nomeFantasia} onChange={set('nomeFantasia')} placeholder="Nobre Embalagens" />
          </Campo>
          <Campo rotulo="Razão social / nome do titular" className="sm:col-span-3" ajuda="Nome que consta no documento">
            <Entrada value={f.razaoSocial} onChange={set('razaoSocial')} />
          </Campo>
          <Campo
            rotulo="CPF ou CNPJ"
            className="sm:col-span-2"
            ajuda={f.cnpj ? (documentoValido(f.cnpj) ? `${tipoDocumento(f.cnpj)} válido` : `${tipoDocumento(f.cnpj)} com dígitos inválidos — confira`) : 'Só números ou com pontuação'}
          >
            <Entrada inputMode="numeric" value={f.cnpj} onChange={set('cnpj')} onBlur={() => setF((x) => ({ ...x, cnpj: formatarDocumento(x.cnpj) }))} placeholder="000.000.000-00" />
          </Campo>
          <Campo rotulo="Endereço" className="sm:col-span-2">
            <Entrada value={f.endereco} onChange={set('endereco')} placeholder="Rua, número, bairro" />
          </Campo>
          <Campo rotulo="Inscrição estadual" className="sm:col-span-2">
            <Entrada value={f.inscricaoEstadual} onChange={set('inscricaoEstadual')} />
          </Campo>
          <Campo rotulo="Cidade" className="sm:col-span-3">
            <Entrada value={f.cidade} onChange={set('cidade')} />
          </Campo>
          <Campo rotulo="UF" className="sm:col-span-1">
            <Entrada value={f.uf} maxLength={2} onChange={(e) => setF({ ...f, uf: e.target.value.toUpperCase() })} />
          </Campo>
          <Campo rotulo="CEP" className="sm:col-span-2">
            <Entrada inputMode="numeric" value={f.cep} onChange={set('cep')} />
          </Campo>
          <Campo rotulo="Telefone / WhatsApp" className="sm:col-span-3">
            <Entrada type="tel" inputMode="tel" value={f.telefone} onChange={set('telefone')} />
          </Campo>
          <Campo rotulo="E-mail" className="sm:col-span-3">
            <Entrada type="email" inputMode="email" autoCapitalize="none" value={f.email} onChange={set('email')} />
          </Campo>
        </div>
      </Card>

      <Card titulo="Pix para receber dos clientes">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
          <Campo rotulo="Tipo da chave" className="sm:col-span-2">
            <Selecao vazio={null} opcoes={TIPOS_CHAVE} value={f.pixTipo} onChange={set('pixTipo')} />
          </Campo>
          <Campo rotulo="Chave Pix" className="sm:col-span-4" ajuda={f.pixChave ? `Vai no QR Code como: ${normalizarChave(f.pixChave, f.pixTipo)}` : 'A mesma chave cadastrada no seu banco'}>
            <Entrada value={f.pixChave} autoCapitalize="none" onChange={set('pixChave')} />
          </Campo>
          <Campo rotulo="Nome do titular da conta" className="sm:col-span-4" ajuda="Como aparece no banco. Vazio = razão social / titular.">
            <Entrada value={f.pixNome} onChange={set('pixNome')} placeholder={f.razaoSocial || f.nomeFantasia} />
          </Campo>
          <Campo rotulo="Cidade da conta" className="sm:col-span-2" ajuda="Vazio = cidade da empresa">
            <Entrada value={f.pixCidade} onChange={set('pixCidade')} placeholder={f.cidade} />
          </Campo>
          <Campo rotulo="Mensagem no rodapé do pedido" className="sm:col-span-6">
            <Entrada value={f.mensagem} onChange={set('mensagem')} />
          </Campo>
        </div>
        {f.pixChave && (
          <p className={`mt-4 rounded-lg p-3 text-sm ${testePix ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
            {testePix ? 'Chave pronta: o QR Code dos pedidos já sai com o valor de cada venda. Faça um teste pagando R$ 0,01 para conferir o nome que aparece no seu banco.' : 'Não foi possível montar o Pix com essa chave.'}
          </p>
        )}
      </Card>

      <div className="flex justify-end">
        <Botao onClick={() => executar((db, st) => salvarEmpresa(db, st, f), 'Dados da empresa salvos.')}>Salvar dados da empresa</Botao>
      </div>
    </Pagina>
  )
}
