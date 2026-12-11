import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { PantallaCarga } from '@/components/ui/feedback'
import { useAuth } from '@/hooks/useAuth'

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <PantallaCarga texto="Verificando sesión…" />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}
