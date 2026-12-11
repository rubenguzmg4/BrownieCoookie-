import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { invalidarInventario } from '@/api/insumos'
import { supabase } from '@/lib/supabase'
import { toNum, toNumOrNull } from '@/lib/utils'
import type { EstadoPedido, MetodoPago, Modalidad, Pago, Pedido, PedidoItem, TipoPago } from '@/types/db'

function mapPedido(r: Record<string, unknown>): Pedido {
  const items = ((r.pedido_items as Record<string, unknown>[] | null) ?? [])
    .map(
      (it): PedidoItem => ({
        ...(it as unknown as PedidoItem),
        combo_id: (it.combo_id as string | null | undefined) ?? null,
        cantidad: toNum(it.cantidad),
        precio_unitario: toNum(it.precio_unitario),
        costo_unitario: toNumOrNull(it.costo_unitario),
      }),
    )
    .sort((a, b) => a.orden - b.orden)
  const pagos = ((r.pagos as Record<string, unknown>[] | null) ?? [])
    .map((pg): Pago => ({ ...(pg as unknown as Pago), monto: toNum(pg.monto) }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
  return {
    ...(r as unknown as Pedido),
    numero: toNum(r.numero),
    cliente: (r.clientes as Pedido['cliente']) ?? null,
    descuento: toNum(r.descuento),
    costo_envio: toNum(r.costo_envio),
    propina: toNum(r.propina),
    pedido_items: items,
    pagos,
  }
}

function invalidarPedidos(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['pedidos'] })
  qc.invalidateQueries({ queryKey: ['clientes'] })
}

/**
 * Todos los pedidos con cliente, productos y pagos. Para un negocio de una persona el volumen es
 * pequeño; si supera ~1000 pedidos habrá que paginar o filtrar por fechas en el servidor.
 */
export function usePedidos() {
  return useQuery({
    queryKey: ['pedidos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pedidos')
        .select('*, clientes(id, nombre, telefono), pedido_items(*), pagos(*)')
        .order('fecha_entrega', { ascending: true })
      if (error) throw error
      return (data ?? []).map(mapPedido)
    },
  })
}

export interface PedidoItemInput {
  receta_id: string | null
  combo_id: string | null
  descripcion: string
  cantidad: number
  precio_unitario: number
  costo_unitario: number | null
}

export interface PedidoInput {
  id?: string | null
  cliente_id: string | null
  cliente_nombre: string | null
  cliente_telefono: string | null
  fecha_entrega: string
  modalidad: Modalidad
  direccion: string | null
  descuento: number
  costo_envio: number
  propina: number
  notas: string | null
  items: PedidoItemInput[]
  anticipo?: { monto: number; metodo: MetodoPago; tipo: TipoPago } | null
}

export function useGuardarPedido() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ items, anticipo, ...pedido }: PedidoInput) => {
      const { data, error } = await supabase.rpc('guardar_pedido', {
        p_pedido: pedido,
        p_items: items,
        p_anticipo: anticipo ?? null,
      })
      if (error) throw error
      return data as string
    },
    onSuccess: () => invalidarPedidos(qc),
  })
}

export function useCambiarEstadoPedido() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, estado }: { id: string; estado: EstadoPedido }) => {
      const { error } = await supabase
        .from('pedidos')
        .update({ estado, entregado_at: estado === 'entregado' ? new Date().toISOString() : null })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => invalidarPedidos(qc),
  })
}

export function useActualizarPropina() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, propina }: { id: string; propina: number }) => {
      const { error } = await supabase.from('pedidos').update({ propina }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => invalidarPedidos(qc),
  })
}

export function useEliminarPedido() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('pedidos').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => invalidarPedidos(qc),
  })
}

export interface PagoInput {
  pedido_id: string
  monto: number
  tipo: TipoPago
  metodo: MetodoPago
  fecha: string
  nota: string | null
  /** Propina recibida junto con este pago (se suma a la del pedido). */
  propinaNueva?: number
  propinaActual?: number
}

export function useRegistrarPago() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ propinaNueva, propinaActual, ...datos }: PagoInput) => {
      if (datos.monto > 0) {
        const { error } = await supabase.from('pagos').insert(datos)
        if (error) throw error
      }
      if (propinaNueva && propinaNueva > 0) {
        const { error } = await supabase
          .from('pedidos')
          .update({ propina: (propinaActual ?? 0) + propinaNueva })
          .eq('id', datos.pedido_id)
        if (error) throw error
      }
    },
    onSuccess: () => invalidarPedidos(qc),
  })
}

export function useEliminarPago() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('pagos').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => invalidarPedidos(qc),
  })
}

/** Descuenta del inventario los insumos de las recetas del pedido. */
export function useProducirPedido() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (pedidoId: string) => {
      const { data, error } = await supabase.rpc('producir_pedido', { p_pedido_id: pedidoId })
      if (error) throw error
      return toNum(data)
    },
    onSuccess: () => {
      invalidarPedidos(qc)
      invalidarInventario(qc)
    },
  })
}

export function useRevertirProduccionPedido() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (pedidoId: string) => {
      const { error } = await supabase.rpc('revertir_produccion_pedido', { p_pedido_id: pedidoId })
      if (error) throw error
    },
    onSuccess: () => {
      invalidarPedidos(qc)
      invalidarInventario(qc)
    },
  })
}
