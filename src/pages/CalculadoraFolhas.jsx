import { useState } from 'react'
import { useDados } from '../lib/dados/contexto.jsx'
import { custosVigentes, ativos } from '../lib/dados/derivados.js'
import { pesoFolhaKg, folhasPorKg, kgParaFolhas, folhasParaKg, pecasPorFolha, folhasParaPacotes, areaFolhaM2, folhasPorTonelada, gramaturaEquivalente, papelValido } from '../lib/calc/papel.js'
import { moeda, numero } from '../lib/formato.js'
import { Campo, Card, Linha, Numero, Pagina, Selecao } from '../components/ui.jsx'

export default function CalculadoraFolhas() {
  const { state } = useDados()
  const papeis = ativos(state.materias_primas).filter((m) => m.tipo === 'papel')
  const custos = custosVigentes(state)
  const [p, setP] = useState({ materiaId: '', larguraCm: 80, alturaCm: 100, espessuraMm: '', modoPeso: 'fpt', folhasPorTonelada: '', gramatura: '', preco: '', precoForma: 't', frete: '', freteForma: 't', ipi: '', ipiForma: '%' })
  const [conv, setConv] = useState({ kg: 1000, folhas: 500 })
  const [corte, setCorte] = useState({ pecaL: 31, pecaA: 31, refileCm: 0 })
  const [plano, setPlano] = useState({ pacotes: 100, unidadesPorPacote: 25, pecasPorUnidade: 1, pecasPorFolha: '', desperdicioPct: 5 })

  const papel = {
    larguraCm: Number(p.larguraCm),
    alturaCm: Number(p.alturaCm),
    folhasPorTonelada: p.modoPeso === 'fpt' ? Number(p.folhasPorTonelada) : 0,
    gramatura: p.modoPeso === 'gramatura' ? Number(p.gramatura) : 0,
  }
  const valido = papelValido(papel)
  // Composição do custo por kg: preço + frete + IPI
  const porKg = (v, forma) => (Number(v) || 0) / (forma === 't' ? 1000 : 1)
  const precoKg = porKg(p.preco, p.precoForma)
  const freteKg = porKg(p.frete, p.freteForma)
  const ipiKg = p.ipiForma === '%' ? (precoKg * (Number(p.ipi) || 0)) / 100 : porKg(p.ipi, p.ipiForma)
  const custoKg = precoKg + freteKg + ipiKg
  const pc = valido ? pecasPorFolha({ folhaL: papel.larguraCm, folhaA: papel.alturaCm, pecaL: Number(corte.pecaL), pecaA: Number(corte.pecaA), refileCm: Number(corte.refileCm) }) : null
  const ppf = Number(plano.pecasPorFolha) || pc?.quantidade || 0
  const fp = valido && ppf ? folhasParaPacotes({ ...plano, pacotes: Number(plano.pacotes), unidadesPorPacote: Number(plano.unidadesPorPacote), pecasPorUnidade: Number(plano.pecasPorUnidade) || 1, pecasPorFolha: ppf, desperdicioPct: Number(plano.desperdicioPct) }) : null

  function escolher(id) {
    const m = papeis.find((x) => x.id === id)
    if (!m) return setP({ ...p, materiaId: '' })
    setP({
      ...p,
      materiaId: id,
      larguraCm: m.larguraCm,
      alturaCm: m.alturaCm,
      espessuraMm: m.espessuraMm ?? '',
      modoPeso: m.folhasPorTonelada ? 'fpt' : 'gramatura',
      folhasPorTonelada: m.folhasPorTonelada ?? '',
      gramatura: m.gramatura ?? '',
      // custo vigente da última compra JÁ inclui frete e IPI
      preco: custos[id]?.custoPorKg ? Number((custos[id].custoPorKg * 1000).toFixed(2)) : '',
      precoForma: 't',
      frete: '',
      ipi: '',
    })
  }

  return (
    <Pagina titulo="Calculadora de folhas de papel" descricao="Peso e custo final da folha (com frete e IPI), conversão kg ↔ folhas, peças por folha e folhas para um lote de pacotes. Não grava nada.">
      <Card titulo="1. Papel">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
          <Campo rotulo="Papel cadastrado" className="sm:col-span-2">
            <Selecao vazio="Digitar medidas" opcoes={papeis.map((m) => ({ value: m.id, label: m.nome }))} value={p.materiaId} onChange={(e) => escolher(e.target.value)} />
          </Campo>
          <Campo rotulo="Largura (cm)">
            <Numero value={p.larguraCm} onChange={(v) => setP({ ...p, materiaId: '', larguraCm: v })} />
          </Campo>
          <Campo rotulo="Altura (cm)">
            <Numero value={p.alturaCm} onChange={(v) => setP({ ...p, materiaId: '', alturaCm: v })} />
          </Campo>
          <Campo rotulo="Espessura (mm)">
            <Numero value={p.espessuraMm} onChange={(v) => setP({ ...p, materiaId: '', espessuraMm: v })} />
          </Campo>
          <div />
          <Campo rotulo="Peso informado por" className="sm:col-span-2">
            <Selecao vazio={null} opcoes={[{ value: 'fpt', label: 'Folhas por tonelada' }, { value: 'gramatura', label: 'Gramatura (g/m²)' }]} value={p.modoPeso} onChange={(e) => setP({ ...p, materiaId: '', modoPeso: e.target.value })} />
          </Campo>
          {p.modoPeso === 'fpt' ? (
            <Campo rotulo="Folhas por tonelada" className="sm:col-span-2">
              <Numero value={p.folhasPorTonelada} onChange={(v) => setP({ ...p, materiaId: '', folhasPorTonelada: v })} placeholder="Ex.: 1100" />
            </Campo>
          ) : (
            <Campo rotulo="Gramatura (g/m²)" className="sm:col-span-2">
              <Numero value={p.gramatura} onChange={(v) => setP({ ...p, materiaId: '', gramatura: v })} />
            </Campo>
          )}
        </div>
        {valido && (
          <div className="mt-4 grid grid-cols-1 gap-x-8 text-sm sm:grid-cols-2">
            <div>
              <Linha rotulo="Área da folha" valor={`${numero(areaFolhaM2(papel), 4)} m²`} />
              <Linha rotulo="Peso de uma folha" valor={`${numero(pesoFolhaKg(papel), 4)} kg`} sub={p.modoPeso === 'fpt' ? '1.000 kg ÷ folhas por tonelada' : 'área × gramatura ÷ 1000'} />
            </div>
            <div>
              <Linha rotulo="Folhas por kg" valor={numero(folhasPorKg(papel), 4)} />
              <Linha rotulo="Folhas por tonelada" valor={numero(folhasPorTonelada(papel), 1)} />
              <Linha rotulo="Gramatura equivalente" valor={`≈ ${numero(gramaturaEquivalente(papel), 0)} g/m²`} />
            </div>
          </div>
        )}
      </Card>

      <Card titulo="2. Custo final do papel (preço + frete + IPI)">
        {p.materiaId && custos[p.materiaId] && <p className="mb-3 text-xs text-slate-500">Preenchido com o custo da última compra deste papel, que já inclui frete e IPI.</p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
          <Campo rotulo="Preço do papel (R$)">
            <Numero value={p.preco} onChange={(v) => setP({ ...p, preco: v })} />
          </Campo>
          <Campo rotulo="Por">
            <Selecao vazio={null} opcoes={[{ value: 't', label: 'tonelada' }, { value: 'kg', label: 'kg' }]} value={p.precoForma} onChange={(e) => setP({ ...p, precoForma: e.target.value })} />
          </Campo>
          <Campo rotulo="Frete (R$)">
            <Numero value={p.frete} onChange={(v) => setP({ ...p, frete: v })} />
          </Campo>
          <Campo rotulo="Por">
            <Selecao vazio={null} opcoes={[{ value: 't', label: 'tonelada' }, { value: 'kg', label: 'kg' }]} value={p.freteForma} onChange={(e) => setP({ ...p, freteForma: e.target.value })} />
          </Campo>
          <Campo rotulo="IPI">
            <Numero value={p.ipi} onChange={(v) => setP({ ...p, ipi: v })} />
          </Campo>
          <Campo rotulo="Cobrado em">
            <Selecao vazio={null} opcoes={[{ value: '%', label: '% do preço' }, { value: 't', label: 'R$ por tonelada' }, { value: 'kg', label: 'R$ por kg' }]} value={p.ipiForma} onChange={(e) => setP({ ...p, ipiForma: e.target.value })} />
          </Campo>
        </div>
        {custoKg > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-x-8 text-sm sm:grid-cols-2">
            <div>
              <Linha rotulo="Papel" valor={`${moeda(precoKg, 4)}/kg`} />
              <Linha rotulo="+ Frete" valor={`${moeda(freteKg, 4)}/kg`} />
              <Linha rotulo="+ IPI" valor={`${moeda(ipiKg, 4)}/kg`} />
              <Linha rotulo="= Custo final por kg" valor={moeda(custoKg, 4)} forte />
            </div>
            <div>
              <Linha rotulo="Custo final por tonelada" valor={moeda(custoKg * 1000, 2)} forte />
              <Linha rotulo="Custo final por folha" valor={valido ? moeda(custoKg * pesoFolhaKg(papel), 4) : '—'} forte sub={valido ? 'custo por kg × peso da folha' : 'informe o papel acima'} />
            </div>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card titulo="3. Conversão kg ↔ folhas">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo rotulo="Quilos">
              <Numero value={conv.kg} onChange={(v) => setConv({ ...conv, kg: v })} />
            </Campo>
            <Campo rotulo="Folhas">
              <Numero value={conv.folhas} onChange={(v) => setConv({ ...conv, folhas: v })} />
            </Campo>
          </div>
          {valido && (
            <div className="mt-3 text-sm">
              <Linha rotulo={`${numero(Number(conv.kg))} kg =`} valor={`${numero(kgParaFolhas(Number(conv.kg), papel).exato, 2)} folhas (${numero(kgParaFolhas(Number(conv.kg), papel).inteiras, 0)} inteiras)`} />
              <Linha rotulo={`${numero(Number(conv.folhas))} folhas =`} valor={`${numero(folhasParaKg(Number(conv.folhas), papel), 3)} kg`} />
              {custoKg > 0 && <Linha rotulo="Custo das folhas" valor={moeda(folhasParaKg(Number(conv.folhas), papel) * custoKg, 2)} />}
            </div>
          )}
        </Card>

        <Card titulo="4. Peças por folha (corte)">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Campo rotulo="Peça: largura (cm)">
              <Numero value={corte.pecaL} onChange={(v) => setCorte({ ...corte, pecaL: v })} />
            </Campo>
            <Campo rotulo="Peça: altura (cm)">
              <Numero value={corte.pecaA} onChange={(v) => setCorte({ ...corte, pecaA: v })} />
            </Campo>
            <Campo rotulo="Refile por borda (cm)">
              <Numero value={corte.refileCm} onChange={(v) => setCorte({ ...corte, refileCm: v })} />
            </Campo>
          </div>
          {pc && (
            <div className="mt-3 text-sm">
              <Linha rotulo="Peças por folha" valor={<strong>{pc.quantidade}</strong>} sub={`Melhor orientação: ${pc.orientacao === 'girada' ? 'peça girada 90°' : 'normal'}`} />
              <Linha rotulo="Aproveitamento da folha" valor={`${numero(pc.aproveitamentoPct, 1)}%`} />
              <Linha rotulo="Sobra (aparas)" valor={`${numero(100 - pc.aproveitamentoPct, 1)}%`} />
            </div>
          )}
        </Card>
      </div>

      <Card titulo="5. Folhas para um lote de pacotes">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
          <Campo rotulo="Pacotes">
            <Numero value={plano.pacotes} onChange={(v) => setPlano({ ...plano, pacotes: v })} />
          </Campo>
          <Campo rotulo="Unidades por pacote">
            <Numero value={plano.unidadesPorPacote} onChange={(v) => setPlano({ ...plano, unidadesPorPacote: v })} />
          </Campo>
          <Campo rotulo="Peças por unidade" ajuda="Ex.: tampa + fundo = 2">
            <Numero value={plano.pecasPorUnidade} onChange={(v) => setPlano({ ...plano, pecasPorUnidade: v })} />
          </Campo>
          <Campo rotulo="Peças por folha" ajuda={pc ? `Vazio = ${pc.quantidade} (calculado acima)` : ''}>
            <Numero value={plano.pecasPorFolha} onChange={(v) => setPlano({ ...plano, pecasPorFolha: v })} />
          </Campo>
          <Campo rotulo="Desperdício (%)" ajuda="Sobre o consumo líquido">
            <Numero value={plano.desperdicioPct} onChange={(v) => setPlano({ ...plano, desperdicioPct: v })} />
          </Campo>
        </div>
        {fp && (
          <div className="mt-4 grid grid-cols-1 gap-x-8 text-sm sm:grid-cols-2">
            <div>
              <Linha rotulo="Folhas por pacote (líquido)" valor={numero(fp.liquidas / Number(plano.pacotes || 1), 4)} />
              <Linha rotulo="Folhas líquidas no lote" valor={numero(fp.liquidas, 2)} />
              <Linha rotulo="+ Desperdício" valor={numero(fp.desperdicio, 2)} />
              <Linha rotulo="Total de folhas" valor={numero(fp.total, 2)} forte />
              <Linha rotulo="Folhas a separar (inteiras)" valor={fp.comprar} />
            </div>
            <div>
              <Linha rotulo="Peso total" valor={`${numero(folhasParaKg(fp.total, papel), 2)} kg`} />
              {custoKg > 0 && (
                <>
                  <Linha rotulo="Custo do papel no lote" valor={moeda(folhasParaKg(fp.total, papel) * custoKg, 2)} />
                  <Linha rotulo="… dos quais desperdício" valor={moeda(folhasParaKg(fp.desperdicio, papel) * custoKg, 2)} />
                  <Linha rotulo="Papel por pacote" valor={moeda((folhasParaKg(fp.total, papel) * custoKg) / Number(plano.pacotes || 1), 4)} forte />
                </>
              )}
            </div>
          </div>
        )}
      </Card>
    </Pagina>
  )
}
