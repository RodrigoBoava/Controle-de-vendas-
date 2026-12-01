// Adaptadores de banco de dados. Todos expõem a mesma interface:
//   listar(tabela) -> Promise<array>
//   inserir(tabela, linhas[]) -> Promise<array>
//   alterar(tabela, id, campos) -> Promise<obj>   (só tabelas de CADASTRO)
//   inserirLote([{ tabela, linhas }]) -> grava tudo junto (tudo ou nada)
//   excluir(tabela, id) -> só CADASTROS nunca usados. O histórico nunca é apagado.

import { TODAS, podeAlterar } from './tabelas.js'

function garantirTabela(t) {
  if (!TODAS.includes(t)) throw new Error(`Tabela desconhecida: ${t}`)
}

function bloquearHistorico(t) {
  if (!podeAlterar(t)) throw new Error(`A tabela "${t}" é histórica e não pode ser alterada. Use um estorno.`)
}

/** Banco em memória — usado nos testes. */
export function bancoMemoria(inicial = {}) {
  const dados = Object.fromEntries(TODAS.map((t) => [t, structuredClone(inicial[t] || [])]))
  return {
    tipo: 'memoria',
    async listar(t) {
      garantirTabela(t)
      return structuredClone(dados[t])
    },
    async inserir(t, linhas) {
      garantirTabela(t)
      dados[t].push(...structuredClone(linhas))
      return linhas
    },
    async inserirLote(lote) {
      lote.forEach(({ tabela }) => garantirTabela(tabela))
      for (const { tabela, linhas } of lote) dados[tabela].push(...structuredClone(linhas))
    },
    async alterar(t, id, campos) {
      garantirTabela(t)
      bloquearHistorico(t)
      const i = dados[t].findIndex((r) => r.id === id)
      if (i < 0) throw new Error('Registro não encontrado')
      dados[t][i] = { ...dados[t][i], ...structuredClone(campos), id }
      return dados[t][i]
    },
    async excluir(t, id) {
      garantirTabela(t)
      bloquearHistorico(t)
      dados[t] = dados[t].filter((r) => r.id !== id)
    },
    _dados: dados,
  }
}

/** Banco no navegador (localStorage) — modo local, sem Supabase configurado. */
export function bancoLocal(prefixo = 'controle-vendas:') {
  const ler = (t) => {
    try {
      return JSON.parse(localStorage.getItem(prefixo + t) || '[]')
    } catch {
      return []
    }
  }
  const gravar = (t, v) => localStorage.setItem(prefixo + t, JSON.stringify(v))
  return {
    tipo: 'local',
    async listar(t) {
      garantirTabela(t)
      return ler(t)
    },
    async inserir(t, linhas) {
      garantirTabela(t)
      gravar(t, [...ler(t), ...linhas])
      return linhas
    },
    async inserirLote(lote) {
      lote.forEach(({ tabela }) => garantirTabela(tabela))
      const novos = {}
      for (const { tabela, linhas } of lote) novos[tabela] = [...(novos[tabela] || ler(tabela)), ...linhas]
      for (const [t, v] of Object.entries(novos)) gravar(t, v)
    },
    async alterar(t, id, campos) {
      garantirTabela(t)
      bloquearHistorico(t)
      const lista = ler(t)
      const i = lista.findIndex((r) => r.id === id)
      if (i < 0) throw new Error('Registro não encontrado')
      lista[i] = { ...lista[i], ...campos, id }
      gravar(t, lista)
      return lista[i]
    },
    async excluir(t, id) {
      garantirTabela(t)
      bloquearHistorico(t)
      gravar(t, ler(t).filter((r) => r.id !== id))
    },
    /** Apaga TODOS os dados deste navegador (só no modo local). */
    limparTudo() {
      TODAS.forEach((t) => localStorage.removeItem(prefixo + t))
    },
    exportar() {
      return Object.fromEntries(TODAS.map((t) => [t, ler(t)]))
    },
  }
}

// --- Supabase -------------------------------------------------------------
// No banco as colunas são snake_case; no app, camelCase.
// Só as chaves do primeiro nível são convertidas (campos JSON ficam como estão).
const paraSnake = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase()), v]))
const paraCamel = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase()), v]))

export function bancoSupabase(cliente) {
  async function listarTudo(t) {
    const passo = 1000
    let de = 0
    const tudo = []
    for (;;) {
      const { data, error } = await cliente.from(t).select('*').range(de, de + passo - 1)
      if (error) throw new Error(`${t}: ${error.message}`)
      tudo.push(...data)
      if (data.length < passo) break
      de += passo
    }
    return tudo.map(paraCamel)
  }
  return {
    tipo: 'supabase',
    cliente,
    async listar(t) {
      garantirTabela(t)
      return listarTudo(t)
    },
    async inserir(t, linhas) {
      garantirTabela(t)
      if (!linhas.length) return []
      const { error } = await cliente.from(t).insert(linhas.map(paraSnake))
      if (error) throw new Error(`${t}: ${error.message}`)
      return linhas
    },
    // Grava várias tabelas numa única transação (função registrar_lote no banco).
    async inserirLote(lote) {
      lote.forEach(({ tabela }) => garantirTabela(tabela))
      const payload = lote.filter((l) => l.linhas.length).map(({ tabela, linhas }) => ({ tabela, linhas: linhas.map(paraSnake) }))
      const { error } = await cliente.rpc('registrar_lote', { lote: payload })
      if (error) throw new Error(error.message)
    },
    async alterar(t, id, campos) {
      garantirTabela(t)
      bloquearHistorico(t)
      const { data, error } = await cliente.from(t).update(paraSnake(campos)).eq('id', id).select()
      if (error) throw new Error(`${t}: ${error.message}`)
      return paraCamel(data[0])
    },
    async excluir(t, id) {
      garantirTabela(t)
      bloquearHistorico(t)
      const { error } = await cliente.from(t).delete().eq('id', id)
      if (error) throw new Error(`${t}: ${error.message}`)
    },
  }
}

export const _conversao = { paraSnake, paraCamel }
