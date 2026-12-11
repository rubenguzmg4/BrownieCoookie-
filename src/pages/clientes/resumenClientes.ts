import { totalesPedido } from '@/lib/pedidos'
import type { Cliente, Pedido } from '@/types/db'

export interface ResumenCliente {
  pedidos: Pedido[]
  numPedidos: number
  totalGastado: number
  saldo: number
  propinas: number
  ultimo: string | null
  favoritos: { descripcion: string; cantidad: number }[]
}

/** Estadísticas por cliente a partir de sus pedidos (sin contar cancelados). */
export function resumirClientes(pedidos: Pedido[]): Map<string, ResumenCliente> {
  const m = new Map<string, ResumenCliente>()
  for (const p of pedidos) {
    if (!p.cliente_id) continue
    let r = m.get(p.cliente_id)
    if (!r) {
      r = { pedidos: [], numPedidos: 0, totalGastado: 0, saldo: 0, propinas: 0, ultimo: null, favoritos: [] }
      m.set(p.cliente_id, r)
    }
    r.pedidos.push(p)
    if (p.estado === 'cancelado') continue
    const t = totalesPedido(p)
    r.numPedidos++
    r.totalGastado += t.total
    r.saldo += Math.max(t.saldo, 0)
    r.propinas += p.propina
    if (!r.ultimo || p.fecha_entrega > r.ultimo) r.ultimo = p.fecha_entrega
  }
  for (const r of m.values()) {
    const conteo = new Map<string, number>()
    for (const p of r.pedidos) {
      if (p.estado === 'cancelado') continue
      for (const it of p.pedido_items) conteo.set(it.descripcion, (conteo.get(it.descripcion) ?? 0) + it.cantidad)
    }
    r.favoritos = [...conteo.entries()]
      .map(([descripcion, cantidad]) => ({ descripcion, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad)
      .slice(0, 3)
    r.pedidos.sort((a, b) => b.fecha_entrega.localeCompare(a.fecha_entrega))
  }
  return m
}

/** Días hasta el próximo cumpleaños (0 = hoy), o null si no hay fecha. */
export function diasParaCumple(c: Pick<Cliente, 'cumpleanos'>): number | null {
  if (!c.cumpleanos) return null
  const [, mm, dd] = c.cumpleanos.split('-').map(Number)
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  let prox = new Date(hoy.getFullYear(), mm - 1, dd)
  if (prox < hoy) prox = new Date(hoy.getFullYear() + 1, mm - 1, dd)
  return Math.round((prox.getTime() - hoy.getTime()) / 86_400_000)
}
