import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { toNum } from '@/lib/utils'
import type { CategoriaGasto, Compra, Gasto, MetodoPago } from '@/types/db'

export function useGastos() {
  return useQuery({
    queryKey: ['gastos'],
    queryFn: async () => {
      const { data, error } = await supabase.from('gastos').select('*').order('fecha', { ascending: false })
      if (error) throw error
      return (data ?? []).map((g): Gasto => ({ ...(g as Gasto), monto: toNum(g.monto) }))
    },
  })
}

/** Compras de insumos con costo (movimientos tipo "compra"). */
export function useCompras() {
  return useQuery({
    queryKey: ['movimientos', 'compras'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('movimientos_insumo')
        .select('id, insumo_id, cantidad, costo_total, fecha, nota, insumos(nombre, unidad)')
        .eq('tipo', 'compra')
        .not('costo_total', 'is', null)
        .order('fecha', { ascending: false })
      if (error) throw error
      return (data ?? []).map((r: Record<string, unknown>): Compra => {
        const ins = r.insumos as { nombre: string; unidad: Compra['unidad'] } | null
        return {
          id: r.id as string,
          insumo_id: r.insumo_id as string,
          insumo_nombre: ins?.nombre ?? 'Insumo eliminado',
          unidad: ins?.unidad ?? 'g',
          cantidad: toNum(r.cantidad),
          costo_total: toNum(r.costo_total),
          fecha: r.fecha as string,
          nota: (r.nota as string | null) ?? null,
        }
      })
    },
  })
}

export interface GastoInput {
  id?: string
  fecha: string
  categoria: CategoriaGasto
  descripcion: string
  monto: number
  metodo: MetodoPago
  fijo: boolean
  nota: string | null
}

export function useGuardarGasto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...campos }: GastoInput) => {
      const { error } = id
        ? await supabase.from('gastos').update(campos).eq('id', id)
        : await supabase.from('gastos').insert(campos)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['gastos'] }),
  })
}

export function useEliminarGasto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('gastos').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['gastos'] }),
  })
}
