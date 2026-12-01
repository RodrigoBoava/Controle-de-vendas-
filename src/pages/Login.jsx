import { useState } from 'react'
import { supabase } from '../lib/dados/contexto.jsx'
import { Botao, Campo, Entrada } from '../components/ui.jsx'

export default function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function entrar(e) {
    e.preventDefault()
    setEnviando(true)
    setErro('')
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
    if (error) {
      if (/fetch|network/i.test(error.message)) setErro('Sem conexão com o servidor. Verifique a internet e tente de novo.')
      else if (error.status === 401 || /api key/i.test(error.message)) setErro('Chave do Supabase inválida na configuração do site (VITE_SUPABASE_ANON_KEY). Corrija na Vercel e faça Redeploy.')
      else if (/not confirmed/i.test(error.message)) setErro('E-mail ainda não confirmado. Confirme o usuário no Supabase (Authentication → Users).')
      else setErro('E-mail ou senha incorretos.')
    }
    setEnviando(false)
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-900 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
      <form onSubmit={entrar} className="w-full max-w-sm space-y-4 rounded-xl bg-white p-6 shadow-xl">
        <div>
          <img src="/icone-192.png" alt="" className="mb-3 h-12 w-12 rounded-xl" />
          <h1 className="text-xl font-bold text-slate-900">Nobre Embalagens</h1>
          <p className="text-sm text-slate-500">Gestão da fábrica</p>
        </div>
        <Campo rotulo="E-mail">
          <Entrada type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Campo>
        <Campo rotulo="Senha">
          <Entrada type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
        </Campo>
        {erro && <p className="text-sm text-red-600">{erro}</p>}
        <Botao type="submit" className="w-full justify-center" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </Botao>
      </form>
    </div>
  )
}
