// Liga o app ao banco. Usa Supabase quando o arquivo .env estiver configurado;
// caso contrário, roda em "modo local" (dados salvos só neste navegador).

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import { bancoLocal, bancoSupabase } from './bancos.js'
import { carregarEstado, VAZIO } from './derivados.js'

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

  const recarregar = useCallback(async () => {
    setCarregando(true)
    try {
      setState(await carregarEstado(db))
    } catch (e) {
      setAviso({ tipo: 'erro', texto: `Erro ao carregar dados: ${e.message}` })
    } finally {
      setCarregando(false)
    }
  }, [db])

  useEffect(() => {
    if (supabase && !sessao) return
    recarregar()
  }, [recarregar, sessao])

  /** Executa uma operação, mostra o erro (se houver) e recarrega os dados. */
  const executar = useCallback(
    async (fn, sucesso) => {
      try {
        const r = await fn(db, state)
        await recarregar()
        if (sucesso) setAviso({ tipo: 'ok', texto: sucesso })
        return r
      } catch (e) {
        setAviso({ tipo: 'erro', texto: e.message })
        throw e
      }
    },
    [db, state, recarregar],
  )

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), aviso.tipo === 'erro' ? 7000 : 3500)
    return () => clearTimeout(t)
  }, [aviso])

  const valor = { db, state, carregando, executar, recarregar, aviso, setAviso, sessao, modo: db.tipo }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export const useDados = () => useContext(Ctx)
