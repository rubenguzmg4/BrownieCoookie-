import { Cookie } from 'lucide-react'
import { Card } from '@/components/ui/card'

/** Se muestra si faltan VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. */
export default function SinConfigurarPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <Card className="max-w-lg p-6">
        <div className="mb-3 flex items-center gap-2 font-semibold text-stone-900">
          <Cookie className="size-5 text-brand-700" /> Falta conectar Supabase
        </div>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-stone-600">
          <li>
            Copia <code className="rounded bg-stone-100 px-1">.env.example</code> como{' '}
            <code className="rounded bg-stone-100 px-1">.env.local</code>.
          </li>
          <li>
            Pega la URL y la clave pública de tu proyecto (Supabase › Project Settings › API).
          </li>
          <li>Reinicia el servidor de desarrollo. En Vercel, agrega las mismas variables en Settings › Environment Variables.</li>
        </ol>
      </Card>
    </div>
  )
}
