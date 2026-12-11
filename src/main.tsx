import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster, toast } from 'sonner'
import App from '@/App'
import { AuthProvider } from '@/hooks/useAuth'
import { registrarServiceWorker } from '@/lib/push'
import { mensajeError } from '@/lib/utils'
import './index.css'

registrarServiceWorker()

const queryClient = new QueryClient({
  defaultOptions: {
    // refetchOnWindowFocus: al volver a la app (Mac, iPhone, iPad) se recargan los datos,
    // así todos los dispositivos se mantienen sincronizados.
    queries: { staleTime: 30_000, refetchOnWindowFocus: true, retry: 1 },
  },
  mutationCache: new MutationCache({
    onError: (error) => toast.error(mensajeError(error)),
  }),
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <App />
          <Toaster position="top-center" richColors closeButton />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
