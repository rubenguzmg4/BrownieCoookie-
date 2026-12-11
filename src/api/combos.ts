import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { toNum, toNumOrNull } from '@/lib/utils'
import type { Combo, ComboItem } from '@/types/db'

function mapCombo(r: Record<string, unknown>): Combo {
  const items = ((r.combo_items as Record<string, unknown>[] | null) ?? [])
    .map((it): ComboItem => ({ ...(it as unknown as ComboItem), cantidad: toNum(it.cantidad) }))
    .sort((a, b) => a.orden - b.orden)
  return { ...(r as unknown as Combo), precio_venta: toNumOrNull(r.precio_venta), combo_items: items }
}

export function useCombos() {
  return useQuery({
    queryKey: ['combos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('combos')
        .select('*, combo_items(id, combo_id, receta_id, insumo_id, cantidad, orden)')
        .order('nombre')
      if (error) throw error
      return (data ?? []).map(mapCombo)
    },
  })
}

/** Igual que useCombos pero sin romper pantallas si la migración 0004 aún no se ejecuta. */
export function useCombosOpcional(): Combo[] {
  const q = useCombos()
  return q.error ? VACIO : (q.data ?? VACIO)
}
const VACIO: Combo[] = []

export interface ComboInput {
  id?: string | null
  nombre: string
  descripcion: string | null
  precio_venta: number | null
  activo: boolean
  items: { receta_id: string | null; insumo_id: string | null; cantidad: number }[]
}

export function useGuardarCombo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ items, ...combo }: ComboInput) => {
      const { data, error } = await supabase.rpc('guardar_combo', { p_combo: combo, p_items: items })
      if (error) throw error
      return data as string
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['combos'] }),
  })
}

export function useEliminarCombo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('combos').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['combos'] }),
  })
}
