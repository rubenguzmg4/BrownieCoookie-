import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { AppLayout } from '@/components/layout/AppLayout'
import { RequireAuth } from '@/components/layout/RequireAuth'
import { PantallaCarga } from '@/components/ui/feedback'
import { supabaseConfigurado } from '@/lib/supabase'
import DashboardPage from '@/pages/DashboardPage'
import LoginPage from '@/pages/LoginPage'
import SinConfigurarPage from '@/pages/SinConfigurarPage'

// Cada módulo se descarga al abrirlo por primera vez (arranque más rápido en el iPhone).
const InsumosPage = lazy(() => import('@/pages/insumos/InsumosPage'))
const RecetasPage = lazy(() => import('@/pages/recetas/RecetasPage'))
const CombosPage = lazy(() => import('@/pages/combos/CombosPage'))
const PedidosPage = lazy(() => import('@/pages/pedidos/PedidosPage'))
const ClientesPage = lazy(() => import('@/pages/clientes/ClientesPage'))
const FinanzasPage = lazy(() => import('@/pages/finanzas/FinanzasPage'))
const ConfiguracionPage = lazy(() => import('@/pages/ConfiguracionPage'))

const L = ({ children }: { children: ReactNode }) => <Suspense fallback={<PantallaCarga />}>{children}</Suspense>

export default function App() {
  if (!supabaseConfigurado) return <SinConfigurarPage />

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="insumos" element={<L><InsumosPage /></L>} />
        <Route path="recetas" element={<L><RecetasPage /></L>} />
        <Route path="recetas/:id" element={<L><RecetasPage /></L>} />
        <Route path="combos" element={<L><CombosPage /></L>} />
        <Route path="pedidos" element={<L><PedidosPage /></L>} />
        <Route path="clientes" element={<L><ClientesPage /></L>} />
        <Route path="finanzas" element={<L><FinanzasPage /></L>} />
        <Route path="configuracion" element={<L><ConfiguracionPage /></L>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
