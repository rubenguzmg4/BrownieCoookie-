import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { borrarFoto } from '@/api/fotos'
import { invalidarInventario } from '@/api/insumos'
import { supabase } from '@/lib/supabase'
import { toNum, toNumOrNull } from '@/lib/utils'
import type { Produccion, Receta, RecetaItem } from '@/types/db'

function mapReceta(r: Record<string, unknown>): Receta {
  const items = ((r.receta_items as Record<string, unknown>[] | null) ?? [])
    .map((it) => ({ ...(it as unknown as RecetaItem), cantidad: toNum(it.cantidad) }))
    .sort((a, b) => a.orden - b.orden)
  return {
    ...(r as unknown as Receta),
    rendimiento: toNum(r.rendimiento),
    tiempo_min: toNum(r.tiempo_min),
    precio_venta: toNumOrNull(r.precio_venta),
    margen_objetivo: toNumOrNull(r.margen_objetivo),
    precio_mercado: toNumOrNull(r.precio_mercado),
    foto_path: (r.foto_path as string | null | undefined) ?? null,
    receta_items: items,
  }
}

export function useRecetas() {
  return useQuery({
    queryKey: ['recetas'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recetas')
        .select('*, receta_items(id, receta_id, insumo_id, cantidad, orden)')
        .order('nombre')
      if (error) throw error
      return (data ?? []).map(mapReceta)
    },
  })
}

export interface RecetaInput {
  id?: string | null
  nombre: string
  categoria: string
  descripcion: string | null
  rendimiento: number
  unidad_rendimiento: string
  tiempo_min: number
  pasos: string | null
  notas: string | null
  precio_venta: number | null
  margen_objetivo: number | null
  items: { insumo_id: string; cantidad: number }[]
}

export function useGuardarReceta() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ items, ...receta }: RecetaInput) => {
      const { data, error } = await supabase.rpc('guardar_receta', { p_receta: receta, p_items: items })
      if (error) throw error
      return data as string
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recetas'] }),
  })
}

export function useActualizarPrecioReceta() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, precio_venta }: { id: string; precio_venta: number | null }) => {
      const { error } = await supabase.from('recetas').update({ precio_venta }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recetas'] }),
  })
}

export function useActualizarPrecioMercado() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, precio_mercado }: { id: string; precio_mercado: number | null }) => {
      const { error } = await supabase.from('recetas').update({ precio_mercado }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recetas'] }),
  })
}

export function useEliminarReceta() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, foto_path }: Pick<Receta, 'id' | 'foto_path'>) => {
      const { error } = await supabase.from('recetas').delete().eq('id', id)
      if (error) throw error
      await borrarFoto(foto_path)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recetas'] }),
  })
}

export function useRegistrarProduccion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: { receta_id: string; lotes: number; nota: string | null }) => {
      const { data, error } = await supabase.rpc('registrar_produccion', {
        p_receta_id: p.receta_id,
        p_lotes: p.lotes,
        p_nota: p.nota,
      })
      if (error) throw error
      return data as string
    },
    onSuccess: () => invalidarInventario(qc),
  })
}

export function useProducciones(limite = 10) {
  return useQuery({
    queryKey: ['producciones', limite],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('producciones')
        .select('*')
        .order('fecha', { ascending: false })
        .limit(limite)
      if (error) throw error
      return (data ?? []).map(
        (r): Produccion => ({
          ...(r as Produccion),
          lotes: toNum(r.lotes),
          unidades: toNum(r.unidades),
          costo_insumos: toNum(r.costo_insumos),
        }),
      )
    },
  })
}

export function useEliminarProduccion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      // Al borrar la producción se borran sus movimientos y el stock se devuelve (trigger).
      const { error } = await supabase.from('producciones').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => invalidarInventario(qc),
  })
}
