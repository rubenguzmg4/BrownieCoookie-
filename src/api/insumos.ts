import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { toNum, toNumOrNull } from '@/lib/utils'
import type { CategoriaInsumo, Insumo, LoteCompra, Movimiento, TipoMovimiento, UnidadBase } from '@/types/db'

function mapInsumo(r: Record<string, unknown>): Insumo {
  return {
    ...(r as unknown as Insumo),
    presentacion_cantidad: toNum(r.presentacion_cantidad),
    presentacion_precio: toNum(r.presentacion_precio),
    costo_unitario: toNum(r.costo_unitario),
    stock_actual: toNum(r.stock_actual),
    stock_minimo: toNum(r.stock_minimo),
  }
}

function mapMovimiento(r: Record<string, unknown>): Movimiento {
  return {
    ...(r as unknown as Movimiento),
    cantidad: toNum(r.cantidad),
    costo_total: toNumOrNull(r.costo_total),
  }
}

export function invalidarInventario(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['insumos'] })
  qc.invalidateQueries({ queryKey: ['movimientos'] })
  qc.invalidateQueries({ queryKey: ['producciones'] })
}

export function useInsumos() {
  return useQuery({
    queryKey: ['insumos'],
    queryFn: async () => {
      const { data, error } = await supabase.from('insumos').select('*').order('nombre')
      if (error) throw error
      return (data ?? []).map(mapInsumo)
    },
  })
}

export interface InsumoInput {
  id?: string
  nombre: string
  categoria: CategoriaInsumo
  unidad: UnidadBase
  presentacion_cantidad: number
  presentacion_precio: number
  stock_minimo: number
  proveedor: string | null
  notas: string | null
  activo: boolean
  /** Solo al crear: se registra como movimiento "ajuste" para dejar historial. */
  stockInicial?: number
}

export function useGuardarInsumo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, stockInicial, ...campos }: InsumoInput) => {
      if (id) {
        const { error } = await supabase.from('insumos').update(campos).eq('id', id)
        if (error) throw error
        return id
      }
      const { data, error } = await supabase.from('insumos').insert(campos).select('id').single()
      if (error) throw error
      const nuevoId = data.id as string
      if (stockInicial && stockInicial !== 0) {
        const { error: e2 } = await supabase
          .from('movimientos_insumo')
          .insert({ insumo_id: nuevoId, tipo: 'ajuste', cantidad: stockInicial, nota: 'Stock inicial' })
        if (e2) throw e2
      }
      return nuevoId
    },
    onSuccess: () => invalidarInventario(qc),
  })
}

export function useEliminarInsumo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('insumos').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => invalidarInventario(qc),
  })
}

export function useMovimientos(insumoId: string | null) {
  return useQuery({
    queryKey: ['movimientos', insumoId],
    enabled: Boolean(insumoId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('movimientos_insumo')
        .select('*')
        .eq('insumo_id', insumoId as string)
        .order('fecha', { ascending: false })
        .limit(100)
      if (error) throw error
      return (data ?? []).map(mapMovimiento)
    },
  })
}

export interface MovimientoInput {
  insumo_id: string
  tipo: TipoMovimiento
  /** Con signo: + entra, − sale. */
  cantidad: number
  costo_total?: number | null
  nota?: string | null
  /** Solo compras: fecha de caducidad YYYY-MM-DD. */
  caduca?: string | null
  /** Si viene, actualiza el costo del insumo con el precio de esta compra. */
  actualizarCosto?: { presentacion_cantidad: number; presentacion_precio: number }
}

export function useRegistrarMovimiento() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ actualizarCosto, ...mov }: MovimientoInput) => {
      const { error } = await supabase.from('movimientos_insumo').insert(mov)
      if (error) throw error
      if (actualizarCosto) {
        const { error: e2 } = await supabase.from('insumos').update(actualizarCosto).eq('id', mov.insumo_id)
        if (e2) throw e2
      }
    },
    onSuccess: () => invalidarInventario(qc),
  })
}

/** Compras recientes (con su caducidad, si la tienen) para las alertas de "por caducar". */
export function useLotesCompra() {
  return useQuery({
    queryKey: ['movimientos', 'lotes'],
    queryFn: async (): Promise<LoteCompra[]> => {
      const { data, error } = await supabase
        .from('movimientos_insumo')
        .select('id, insumo_id, cantidad, caduca, fecha')
        .eq('tipo', 'compra')
        .order('fecha', { ascending: false })
        .limit(1000)
      if (error) {
        if (error.code === '42703') return [] // migración 0004 aún no ejecutada
        throw error
      }
      return (data ?? []).map((r) => ({ ...(r as LoteCompra), cantidad: toNum(r.cantidad) }))
    },
  })
}

export function useEliminarMovimiento() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('movimientos_insumo').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => invalidarInventario(qc),
  })
}
