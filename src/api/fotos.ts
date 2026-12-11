import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { comprimirImagen } from '@/lib/imagen'
import { supabase } from '@/lib/supabase'
import type { Receta } from '@/types/db'

const BUCKET = 'fotos'
const VIGENCIA_S = 60 * 60 // las URLs firmadas duran 1 h

/** URLs firmadas (bucket privado) para varias fotos a la vez: Map ruta → URL. */
export function useFotoUrls(rutas: (string | null | undefined)[]) {
  const unicas = Array.from(new Set(rutas.filter((r): r is string => Boolean(r)))).sort()
  return useQuery({
    queryKey: ['fotos', unicas],
    enabled: unicas.length > 0,
    staleTime: (VIGENCIA_S - 10 * 60) * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(unicas, VIGENCIA_S)
      if (error) throw error
      const mapa = new Map<string, string>()
      for (const x of data ?? []) if (x.path && x.signedUrl) mapa.set(x.path, x.signedUrl)
      return mapa
    },
  })
}

async function borrarArchivo(ruta: string | null) {
  if (ruta) await supabase.storage.from(BUCKET).remove([ruta]) // best effort
}

export function useSubirFotoReceta() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ receta, archivo }: { receta: Receta; archivo: File }) => {
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) throw new Error('Sesión expirada, vuelve a ingresar.')
      const blob = await comprimirImagen(archivo)
      const ruta = `${auth.user.id}/recetas/${receta.id}-${Date.now()}.jpg`
      const { error } = await supabase.storage.from(BUCKET).upload(ruta, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
      if (error) throw error
      const { error: e2 } = await supabase.from('recetas').update({ foto_path: ruta }).eq('id', receta.id)
      if (e2) {
        await borrarArchivo(ruta)
        throw e2
      }
      await borrarArchivo(receta.foto_path)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recetas'] }),
  })
}

export function useQuitarFotoReceta() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (receta: Receta) => {
      const { error } = await supabase.from('recetas').update({ foto_path: null }).eq('id', receta.id)
      if (error) throw error
      await borrarArchivo(receta.foto_path)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recetas'] }),
  })
}

export { borrarArchivo as borrarFoto }
