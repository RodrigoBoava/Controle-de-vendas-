// Liga o app ao banco. Usa Supabase quando o arquivo .env estiver configurado;
// caso contrário, roda em "modo local" (dados salvos só neste navegador).

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import { bancoLocal, bancoSupabase } from './bancos.js'
import { VAZIO } from './derivados.js'

const URL_SB = import.meta.env.VITE_SUPABASE_URL
const CHAVE_SB = import.meta.env.VITE_SUPABASE_ANON_KEY
export const supabase = URL_SB && CHAVE_SB ? createClient(URL_SB, CHAVE_SB) : null

const Ctx = createContext(null)

export function DadosProvider({ children }) {
  const db = useMemo(() => (supabase ? bancoSupabase(supabase) : bancoLocal()), [])
  const [sessao, setSessao] = useState(supabase ? undefined : null)
  const [state, setState] = useState(VAZIO)
  const [carregando, setCarregando] = useState(true)
  const [aviso, setAviso] = useState(null)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  // A auditoria (histórico de cliques) cresce sem parar e só é usada na tela de
  // Rastreabilidade: é carregada só quando essa tela pede.
  const [comAuditoria, setComAuditoria] = useState(false)

  /**
   * Recarrega os dados. Sem argumento: tudo (menos a auditoria, se ninguém pediu).
   * Com uma lista: só essas tabelas — depois de salvar algo, só o que mudou.
   */
  const recarregar = useCallback(
    async (tabelas) => {
      const lista = (tabelas || Object.keys(VAZIO)).filter((t) => t !== 'auditoria' || comAuditoria)
      if (!lista.length) return
      if (!tabelas) setCarregando(true)
      try {
        const entradas = await Promise.all(lista.map(async (t) => [t, await db.listar(t)]))
        setState((atual) => ({ ...atual, ...Object.fromEntries(entradas) }))
      } catch (e) {
        setAviso({ tipo: 'erro', texto: `Erro ao carregar dados: ${e.message}` })
      } finally {
        if (!tabelas) setCarregando(false)
      }
    },
    [db, comAuditoria],
  )

  const carregarAuditoria = useCallback(async () => {
    setComAuditoria(true)
    try {
      const auditoria = await db.listar('auditoria')
      setState((atual) => ({ ...atual, auditoria }))
    } catch (e) {
      setAviso({ tipo: 'erro', texto: `Erro ao carregar o histórico: ${e.message}` })
    }
  }, [db])

  // Carga inicial (e ao entrar/sair). Não depende de `recarregar` para não repetir a carga.
  const logado = !!sessao
  useEffect(() => {
    if (supabase && !logado) return
    recarregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logado])

  /** Executa uma operação, mostra o erro (se houver) e recarrega os dados. */
  // Trava contra toque duplo: enquanto uma gravação está em andamento, outra é ignorada
  // (evita, por exemplo, cancelar a mesma venda ou compra duas vezes).
  const ocupado = useRef(false)
  const executar = useCallback(
    async (fn, sucesso) => {
      if (ocupado.current) return undefined
      ocupado.current = true
      try {
        // Anota quais tabelas a operação gravou, para recarregar só elas.
        const tocadas = new Set()
        const dbAnotado = {
          ...db,
          inserir: (t, ...a) => (tocadas.add(t), db.inserir(t, ...a)),
          inserirLote: (lote) => (lote.forEach((b) => tocadas.add(b.tabela)), db.inserirLote(lote)),
          alterar: (t, ...a) => (tocadas.add(t), db.alterar(t, ...a)),
          excluir: (t, ...a) => (tocadas.add(t), db.excluir(t, ...a)),
          limparTudo: db.limparTudo && ((...a) => (Object.keys(VAZIO).forEach((t) => tocadas.add(t)), db.limparTudo(...a))),
        }
        const r = await fn(dbAnotado, state)
        await recarregar(tocadas.size ? [...tocadas] : undefined)
        if (sucesso) setAviso({ tipo: 'ok', texto: sucesso })
        return r
      } catch (e) {
        setAviso({ tipo: 'erro', texto: e.message })
        throw e
      } finally {
        ocupado.current = false
      }
    },
    [db, state, recarregar],
  )

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), aviso.tipo === 'erro' ? 7000 : 3500)
    return () => clearTimeout(t)
  }, [aviso])

  const valor = { db, state, carregando, executar, recarregar, carregarAuditoria, aviso, setAviso, sessao, modo: db.tipo }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export const useDados = () => useContext(Ctx)
