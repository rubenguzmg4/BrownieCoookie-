import { useEffect, useState, type ComponentType } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import {
  Bell,
  BookOpen,
  ClipboardList,
  Cookie,
  Gift,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import { useConfig } from '@/api/config'
import { useInsumos } from '@/api/insumos'
import { usePedidos } from '@/api/pedidos'
import { useAuth } from '@/hooks/useAuth'
import { claveDia, estaAtrasado, totalesPedido } from '@/lib/pedidos'
import { requiereReposicion } from '@/lib/stock'
import { cn } from '@/lib/utils'
import { useAlertasCaducidad } from '@/pages/insumos/PorCaducar'

interface NavItem {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
  end?: boolean
  alertas?: 'stock' | 'pedidos'
}

const NAV: NavItem[] = [
  { to: '/', label: 'Inicio', icon: LayoutDashboard, end: true },
  { to: '/pedidos', label: 'Pedidos', icon: ClipboardList, alertas: 'pedidos' },
  { to: '/clientes', label: 'Clientes', icon: Users },
  { to: '/insumos', label: 'Insumos y stock', icon: Package, alertas: 'stock' },
  { to: '/recetas', label: 'Recetas', icon: BookOpen },
  { to: '/combos', label: 'Combos y cajas', icon: Gift },
  { to: '/finanzas', label: 'Finanzas', icon: TrendingUp },
  { to: '/configuracion', label: 'Configuración', icon: Settings },
]

/** Insumos bajo el mínimo + insumos con algo por caducar (sin contar dos veces). */
function useAlertasStock() {
  const { data } = useInsumos()
  const caducidades = useAlertasCaducidad()
  const ids = new Set((data ?? []).filter(requiereReposicion).map((i) => i.id))
  for (const a of caducidades) ids.add(a.insumo.id)
  return ids.size
}

/** Pedidos atrasados + los que se entregan hoy. */
function useAlertasPedidos() {
  const { data } = usePedidos()
  const hoy = claveDia(new Date())
  return (data ?? []).filter((p) => estaAtrasado(p) || (totalesPedido(p).activo && claveDia(p.fecha_entrega) === hoy)).length
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, signOut } = useAuth()
  const { config } = useConfig()
  const alertasStock = useAlertasStock()
  const alertasPedidos = useAlertasPedidos()

  return (
    <div className="flex h-full flex-col">
      <Link to="/" onClick={onNavigate} className="flex items-center gap-3 px-5 pt-5 pb-6">
        <span className="grid size-10 place-items-center rounded-xl bg-brand-700 text-white shadow-sm">
          <Cookie className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold text-stone-900">{config.nombre_negocio}</span>
          <span className="block text-xs text-stone-500">Gestión de repostería</span>
        </span>
      </Link>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                isActive ? 'bg-brand-700 text-white shadow-sm' : 'text-stone-600 hover:bg-brand-100/70 hover:text-stone-900',
              )
            }
          >
            {({ isActive }) => {
              const n = item.alertas === 'stock' ? alertasStock : item.alertas === 'pedidos' ? alertasPedidos : 0
              return (
              <>
                <item.icon className="size-[18px] shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
                {n > 0 && (
                  <span
                    className={cn(
                      'min-w-5 rounded-full px-1.5 text-center text-xs font-semibold tabular-nums',
                      isActive ? 'bg-white/25 text-white' : item.alertas === 'pedidos' ? 'bg-brand-600 text-white' : 'bg-amber-500 text-white',
                    )}
                  >
                    {n}
                  </span>
                )}
              </>
              )
            }}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-stone-200/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2 rounded-xl px-2 py-1.5">
          <span className="grid size-8 place-items-center rounded-full bg-brand-200 text-sm font-semibold text-brand-800 uppercase">
            {user?.email?.[0] ?? '?'}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs text-stone-600">{user?.email}</span>
          <button
            onClick={signOut}
            className="cursor-pointer rounded-lg p-2 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

export function AppLayout() {
  const [menuAbierto, setMenuAbierto] = useState(false)
  const location = useLocation()
  const alertas = useAlertasStock()

  useEffect(() => setMenuAbierto(false), [location.pathname])

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Barra lateral fija (escritorio / iPad horizontal) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-stone-200/70 bg-white/80 backdrop-blur lg:block">
        <SidebarContent />
      </aside>

      {/* Barra superior (móvil / tablet vertical) */}
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-stone-200/70 bg-white/85 px-3 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
        <button
          onClick={() => setMenuAbierto(true)}
          className="cursor-pointer rounded-lg p-2.5 text-stone-700 hover:bg-stone-100"
          aria-label="Abrir menú"
        >
          <Menu className="size-5" />
        </button>
        <Link to="/" className="flex flex-1 items-center gap-2 py-3 font-semibold text-stone-900">
          <Cookie className="size-5 text-brand-700" /> BrownieCookie
        </Link>
        <Link
          to="/insumos?filtro=bajo"
          className="relative rounded-lg p-2.5 text-stone-700 hover:bg-stone-100"
          aria-label="Alertas de stock"
        >
          <Bell className="size-5" />
          {alertas > 0 && (
            <span className="absolute top-1 right-1 min-w-4 rounded-full bg-amber-500 px-1 text-center text-[10px] font-bold text-white">
              {alertas}
            </span>
          )}
        </Link>
      </header>

      {/* Menú deslizable en móvil */}
      {menuAbierto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-stone-900/40" onClick={() => setMenuAbierto(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white pt-[env(safe-area-inset-top)] shadow-2xl">
            <button
              onClick={() => setMenuAbierto(false)}
              className="absolute top-[calc(env(safe-area-inset-top)+1rem)] right-3 cursor-pointer rounded-lg p-2 text-stone-500 hover:bg-stone-100"
              aria-label="Cerrar menú"
            >
              <X className="size-5" />
            </button>
            <SidebarContent onNavigate={() => setMenuAbierto(false)} />
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl px-4 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-8">
        <Outlet />
      </main>
    </div>
  )
}
