import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { Cookie } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Spinner } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { mensajeError } from '@/lib/utils'

export default function LoginPage() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const destino = (location.state as { from?: string } | null)?.from ?? '/'
  if (session) return <Navigate to={destino} replace />

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setEnviando(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setEnviando(false)
    if (error) setError(mensajeError(error))
    else navigate(destino, { replace: true })
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-brand-50 via-cream to-brand-100 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 grid size-14 place-items-center rounded-2xl bg-brand-700 text-white shadow-lg shadow-brand-700/20">
            <Cookie className="size-7" />
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">BrownieCookie</h1>
          <p className="mt-1 text-sm text-stone-500">Gestión de tu repostería</p>
        </div>
        <Card className="p-6">
          <form onSubmit={onSubmit} className="space-y-4">
            <Field label="Correo" htmlFor="email">
              <Input
                id="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label="Contraseña" htmlFor="password">
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={enviando}>
              {enviando ? <Spinner className="text-white" /> : 'Ingresar'}
            </Button>
          </form>
        </Card>
        <p className="mt-4 text-center text-xs text-stone-400">Acceso privado · solo usuarios autorizados</p>
      </div>
    </div>
  )
}
