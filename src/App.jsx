import { lazy, Suspense, useEffect, useState } from 'react'
import { HashRouter, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { DadosProvider, supabase, useDados } from './lib/dados/contexto.jsx'
import { alertas as calcAlertas } from './lib/dados/derivados.js'
import { useTravarRolagem } from './components/ui.jsx'
import Login from './pages/Login.jsx'

// Cada tela é carregada só quando é aberta: o site abre mais rápido no celular.
const Painel = lazy(() => import('./pages/Painel.jsx'))
const Fornecedores = lazy(() => import('./pages/Fornecedores.jsx'))
const Materias = lazy(() => import('./pages/Materias.jsx'))
const Compras = lazy(() => import('./pages/Compras.jsx'))
const Estoque = lazy(() => import('./pages/Estoque.jsx'))
const CalculadoraFolhas = lazy(() => import('./pages/CalculadoraFolhas.jsx'))
const Produtos = lazy(() => import('./pages/Produtos.jsx'))
const FichaTecnica = lazy(() => import('./pages/FichaTecnica.jsx'))
const CalculadoraCustos = lazy(() => import('./pages/CalculadoraCustos.jsx'))
const Producao = lazy(() => import('./pages/Producao.jsx'))
const Perdas = lazy(() => import('./pages/Perdas.jsx'))
const Precos = lazy(() => import('./pages/Precos.jsx'))
const HistoricoCustos = lazy(() => import('./pages/HistoricoCustos.jsx'))
const Simulador = lazy(() => import('./pages/Simulador.jsx'))
const Alertas = lazy(() => import('./pages/Alertas.jsx'))
const Auditoria = lazy(() => import('./pages/Auditoria.jsx'))
const Clientes = lazy(() => import('./pages/Clientes.jsx'))
const Vendas = lazy(() => import('./pages/Vendas.jsx'))
const RelatorioVendas = lazy(() => import('./pages/RelatorioVendas.jsx'))
const Empresa = lazy(() => import('./pages/Empresa.jsx'))
const Documento = lazy(() => import('./pages/Documento.jsx'))

const MENU = [
  { grupo: 'Visão geral', itens: [['/', 'Painel'], ['/alertas', 'Alertas de margem']] },
  { grupo: 'Vendas', itens: [['/vendas', 'Vendas'], ['/vendas/relatorio', 'Relatório de vendas'], ['/clientes', 'Clientes']] },
  { grupo: 'Cadastros', itens: [['/produtos', 'Produtos'], ['/materias', 'Matérias-primas'], ['/fornecedores', 'Fornecedores']] },
  { grupo: 'Compras e estoque', itens: [['/compras', 'Compras e notas'], ['/estoque', 'Estoque'], ['/perdas', 'Perdas e desperdício']] },
  { grupo: 'Fabricação', itens: [['/fichas', 'Fichas técnicas'], ['/producao', 'Produção'], ['/custos', 'Calculadora de custos'], ['/folhas', 'Calculadora de folhas']] },
  { grupo: 'Preços', itens: [['/precos', 'Preços e margens'], ['/historico', 'Histórico de custos'], ['/simulador', 'Simulador']] },
  { grupo: 'Controle', itens: [['/empresa', 'Dados da empresa'], ['/auditoria', 'Rastreabilidade']] },
]
const TITULOS = Object.fromEntries(MENU.flatMap((g) => g.itens))

const Icone = {
  inicio: 'M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5',
  vendas: 'M4 5h16v14H4zM4 9h16M8 14h3',
  producao: 'M3 20V9l5 3V9l5 3V5h4l1 3h3v12zM7 16h2m4 0h2',
  menu: 'M4 6h16M4 12h16M4 18h16',
}
function Svg({ d }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

/** Barra fixa embaixo (só no celular): os atalhos do dia a dia ao alcance do polegar. */
function BarraInferior({ abrirMenu, alertas }) {
  const navegar = useNavigate()
  const item = 'flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium'
  const cor = ({ isActive }) => `${item} ${isActive ? 'text-indigo-600' : 'text-slate-500'}`
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Atalhos">
      <div className="mx-auto flex max-w-lg items-stretch">
        <NavLink to="/" end className={cor}>
          <Svg d={Icone.inicio} />
          Início
        </NavLink>
        <NavLink to="/vendas" end className={cor}>
          <Svg d={Icone.vendas} />
          Vendas
        </NavLink>
        <div className="flex flex-1 items-center justify-center">
          <button
            type="button"
            onClick={() => navegar('/vendas', { state: { novaVenda: Date.now() } })}
            className="-mt-5 flex h-14 w-14 flex-col items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 active:bg-indigo-700"
            aria-label="Nova venda"
          >
            <span className="text-2xl leading-none">+</span>
            <span className="text-[10px] font-semibold leading-none">Venda</span>
          </button>
        </div>
        <NavLink to="/producao" className={cor}>
          <Svg d={Icone.producao} />
          Produção
        </NavLink>
        <button type="button" onClick={abrirMenu} className={`${item} relative text-slate-500`}>
          <Svg d={Icone.menu} />
          Menu
          {alertas > 0 && <span className="absolute right-[calc(50%-16px)] top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" />}
        </button>
      </div>
    </nav>
  )
}

function Carregando({ texto = 'Carregando…' }) {
  return (
    <div className="flex items-center gap-3 py-10 text-sm text-slate-500">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600" />
      {texto}
    </div>
  )
}

function Layout() {
  const { modo, aviso, setAviso, carregando, state, sessao } = useDados()
  const [menuAberto, setMenuAberto] = useState(false)
  const { pathname } = useLocation()
  const qtdAlertas = calcAlertas(state).filter((a) => a.nivel).length
  useTravarRolagem(menuAberto)

  // Ao trocar de tela, volta para o topo (o HashRouter não faz isso sozinho).
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  if (supabase && sessao === undefined) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Carregando />
      </div>
    )
  }
  if (supabase && !sessao) return <Login />

  // Pedido de venda: folha limpa, sem menu (para imprimir e salvar em PDF)
  if (pathname.startsWith('/documento/')) {
    return carregando && !state.vendas.length ? (
      <div className="flex min-h-dvh items-center justify-center">
        <Carregando texto="Carregando pedido…" />
      </div>
    ) : (
      <Suspense fallback={<Carregando />}>
        <Routes>
          <Route path="/documento/:id" element={<Documento />} />
        </Routes>
      </Suspense>
    )
  }

  return (
    <div className="min-h-dvh bg-slate-50 lg:flex">
      {/* Menu lateral: fixo no computador, gaveta deslizante no celular */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[min(18rem,85vw)] flex-col bg-slate-900 text-slate-300 shadow-2xl transition-transform duration-200 ease-out lg:sticky lg:top-0 lg:h-dvh lg:w-64 lg:translate-x-0 lg:shadow-none ${menuAberto ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Menu principal"
      >
        <div className="flex items-start justify-between gap-2 border-b border-slate-800 px-5 pb-4 pt-[calc(1rem+env(safe-area-inset-top))] lg:pt-4">
          <div className="min-w-0 flex-1">
            <div className="rounded-xl bg-white px-3 py-2">
              <img src="/logo.webp" alt="Nobre Embalagens" className="mx-auto h-20 w-auto" />
            </div>
            <p className="mt-2 text-xs text-slate-400">Gestão da fábrica</p>
          </div>
          <button className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-slate-400 hover:bg-slate-800 lg:hidden" onClick={() => setMenuAberto(false)} aria-label="Fechar menu">
            ×
          </button>
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto overscroll-contain p-3" onClick={() => setMenuAberto(false)}>
          {MENU.map((g) => (
            <div key={g.grupo}>
              <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{g.grupo}</p>
              {g.itens.map(([para, rotulo]) => (
                <NavLink
                  key={para}
                  to={para}
                  end={para === '/' || para === '/vendas'}
                  className={({ isActive }) => `flex items-center justify-between rounded-lg px-3 py-2.5 text-[15px] lg:px-2 lg:py-1.5 lg:text-sm ${isActive ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800 hover:text-white active:bg-slate-800'}`}
                >
                  {rotulo}
                  {para === '/alertas' && qtdAlertas > 0 && <span className="rounded-full bg-red-500 px-1.5 text-xs text-white">{qtdAlertas}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-slate-800 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-xs">
          {modo === 'local' ? (
            <p className="text-amber-300">Modo local: os dados ficam só neste navegador. Configure o Supabase para uso real.</p>
          ) : (
            <div className="space-y-2">
              <p className="text-emerald-300">Conectado ao Supabase</p>
              <p className="truncate text-slate-400">{sessao?.user?.email}</p>
              <button className="py-1 text-slate-300 underline" onClick={() => supabase.auth.signOut()}>
                Sair
              </button>
            </div>
          )}
        </div>
      </aside>
      <div
        className={`fixed inset-0 z-30 bg-slate-900/50 transition-opacity duration-200 lg:hidden ${menuAberto ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        onClick={() => setMenuAberto(false)}
        aria-hidden="true"
      />

      <main className="min-w-0 flex-1">
        {/* Barra do topo no celular (respeita o notch do iPhone) */}
        <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-slate-200 bg-white/95 px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] backdrop-blur lg:hidden">
          <button className="relative flex h-11 w-11 items-center justify-center rounded-lg text-slate-700 active:bg-slate-100" onClick={() => setMenuAberto(true)} aria-label="Abrir menu">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
            {qtdAlertas > 0 && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" />}
          </button>
          <img src="/icone-192.png" alt="" className="h-9 w-9 shrink-0 rounded-lg border border-slate-200" />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold text-slate-900">{TITULOS[pathname] || 'Nobre Embalagens'}</p>
            <p className="text-[11px] leading-none text-slate-500">Nobre Embalagens</p>
          </div>
        </header>

        <div className="mx-auto max-w-7xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-4 sm:px-8 sm:pt-8 lg:pb-8">
          {carregando && !state.produtos.length && !state.materias_primas.length ? (
            <Carregando texto="Carregando dados…" />
          ) : (
            <Suspense fallback={<Carregando />}>
              <Routes>
                <Route path="/" element={<Painel />} />
                <Route path="/alertas" element={<Alertas />} />
                <Route path="/vendas" element={<Vendas />} />
                <Route path="/vendas/relatorio" element={<RelatorioVendas />} />
                <Route path="/clientes" element={<Clientes />} />
                <Route path="/empresa" element={<Empresa />} />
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
                <Route path="*" element={<Painel />} />
              </Routes>
            </Suspense>
          )}
        </div>
      </main>

      <BarraInferior abrirMenu={() => setMenuAberto(true)} alertas={qtdAlertas} />

      {aviso && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[60] lg:bottom-4 rounded-xl px-4 py-3 text-sm shadow-lg sm:inset-x-auto sm:right-4 sm:max-w-md ${aviso.tipo === 'erro' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'}`}
          onClick={() => setAviso(null)}
        >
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
