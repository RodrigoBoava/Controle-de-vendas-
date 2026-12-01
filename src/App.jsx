import { useState } from 'react'
import { HashRouter, NavLink, Route, Routes } from 'react-router-dom'
import { DadosProvider, supabase, useDados } from './lib/dados/contexto.jsx'
import { alertas as calcAlertas } from './lib/dados/derivados.js'
import Login from './pages/Login.jsx'
import Painel from './pages/Painel.jsx'
import Fornecedores from './pages/Fornecedores.jsx'
import Materias from './pages/Materias.jsx'
import Compras from './pages/Compras.jsx'
import Estoque from './pages/Estoque.jsx'
import CalculadoraFolhas from './pages/CalculadoraFolhas.jsx'
import Produtos from './pages/Produtos.jsx'
import FichaTecnica from './pages/FichaTecnica.jsx'
import CalculadoraCustos from './pages/CalculadoraCustos.jsx'
import Producao from './pages/Producao.jsx'
import Perdas from './pages/Perdas.jsx'
import Precos from './pages/Precos.jsx'
import HistoricoCustos from './pages/HistoricoCustos.jsx'
import Simulador from './pages/Simulador.jsx'
import Alertas from './pages/Alertas.jsx'
import Auditoria from './pages/Auditoria.jsx'

const MENU = [
  { grupo: 'Visão geral', itens: [['/', 'Painel'], ['/alertas', 'Alertas de margem']] },
  { grupo: 'Cadastros', itens: [['/produtos', 'Produtos'], ['/materias', 'Matérias-primas'], ['/fornecedores', 'Fornecedores']] },
  { grupo: 'Compras e estoque', itens: [['/compras', 'Compras e notas'], ['/estoque', 'Estoque'], ['/perdas', 'Perdas e desperdício']] },
  { grupo: 'Fabricação', itens: [['/fichas', 'Fichas técnicas'], ['/producao', 'Produção'], ['/custos', 'Calculadora de custos'], ['/folhas', 'Calculadora de folhas']] },
  { grupo: 'Preços', itens: [['/precos', 'Preços e margens'], ['/historico', 'Histórico de custos'], ['/simulador', 'Simulador']] },
  { grupo: 'Controle', itens: [['/auditoria', 'Rastreabilidade']] },
]

function Layout() {
  const { modo, aviso, setAviso, carregando, state, sessao } = useDados()
  const [menuAberto, setMenuAberto] = useState(false)
  const qtdAlertas = calcAlertas(state).filter((a) => a.nivel).length

  if (supabase && sessao === undefined) return <div className="p-10 text-slate-500">Carregando…</div>
  if (supabase && !sessao) return <Login />

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      <aside className={`${menuAberto ? 'block' : 'hidden'} fixed inset-y-0 left-0 z-40 w-64 overflow-y-auto bg-slate-900 text-slate-300 lg:sticky lg:top-0 lg:block lg:h-screen`}>
        <div className="border-b border-slate-800 px-5 py-4">
          <p className="text-lg font-bold text-white">Nobre Embalagens</p>
          <p className="text-xs text-slate-400">Gestão da fábrica · Fase 1</p>
        </div>
        <nav className="space-y-5 p-3" onClick={() => setMenuAberto(false)}>
          {MENU.map((g) => (
            <div key={g.grupo}>
              <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{g.grupo}</p>
              {g.itens.map(([para, rotulo]) => (
                <NavLink key={para} to={para} end={para === '/'} className={({ isActive }) => `flex items-center justify-between rounded-lg px-2 py-1.5 text-sm ${isActive ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800 hover:text-white'}`}>
                  {rotulo}
                  {para === '/alertas' && qtdAlertas > 0 && <span className="rounded-full bg-red-500 px-1.5 text-xs text-white">{qtdAlertas}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-slate-800 p-4 text-xs">
          {modo === 'local' ? (
            <p className="text-amber-300">Modo local: os dados ficam só neste navegador. Configure o Supabase para uso real.</p>
          ) : (
            <div className="space-y-2">
              <p className="text-emerald-300">Conectado ao Supabase</p>
              <p className="truncate text-slate-400">{sessao?.user?.email}</p>
              <button className="text-slate-300 underline" onClick={() => supabase.auth.signOut()}>
                Sair
              </button>
            </div>
          )}
        </div>
      </aside>
      {menuAberto && <div className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={() => setMenuAberto(false)} />}

      <main className="min-w-0 flex-1">
        <div className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button className="rounded border border-slate-300 px-2 py-1 text-sm" onClick={() => setMenuAberto(true)}>
            ☰ Menu
          </button>
          <span className="font-semibold">Nobre Embalagens</span>
        </div>
        <div className="mx-auto max-w-7xl p-4 sm:p-8">
          {carregando && !state.produtos.length && !state.materias_primas.length ? (
            <p className="text-slate-500">Carregando dados…</p>
          ) : (
            <Routes>
              <Route path="/" element={<Painel />} />
              <Route path="/alertas" element={<Alertas />} />
              <Route path="/produtos" element={<Produtos />} />
              <Route path="/materias" element={<Materias />} />
              <Route path="/fornecedores" element={<Fornecedores />} />
              <Route path="/compras" element={<Compras />} />
              <Route path="/estoque" element={<Estoque />} />
              <Route path="/perdas" element={<Perdas />} />
              <Route path="/fichas" element={<FichaTecnica />} />
              <Route path="/producao" element={<Producao />} />
              <Route path="/custos" element={<CalculadoraCustos />} />
              <Route path="/folhas" element={<CalculadoraFolhas />} />
              <Route path="/precos" element={<Precos />} />
              <Route path="/historico" element={<HistoricoCustos />} />
              <Route path="/simulador" element={<Simulador />} />
              <Route path="/auditoria" element={<Auditoria />} />
            </Routes>
          )}
        </div>
      </main>

      {aviso && (
        <div className={`fixed bottom-4 right-4 z-[60] max-w-md rounded-lg px-4 py-3 text-sm shadow-lg ${aviso.tipo === 'erro' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'}`} onClick={() => setAviso(null)}>
          {aviso.texto}
        </div>
      )}
    </div>
  )
}

export default function App() {
  return (
    <DadosProvider>
      <HashRouter>
        <Layout />
      </HashRouter>
    </DadosProvider>
  )
}
