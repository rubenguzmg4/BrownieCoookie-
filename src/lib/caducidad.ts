import type { Insumo, LoteCompra } from '@/types/db'

export interface AlertaCaducidad {
  insumo: Insumo
  lote: LoteCompra
  /** Días que faltan (negativo = ya caducó). */
  dias: number
  /** Cantidad estimada que sigue en stock de esa compra (unidad base). */
  cantidad: number
}

export function diasHasta(fechaYmd: string, hoy = new Date()) {
  const [y, m, d] = fechaYmd.split('-').map(Number)
  const objetivo = new Date(y, m - 1, d)
  const base = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  return Math.round((objetivo.getTime() - base.getTime()) / 86_400_000)
}

/**
 * Caducidad "simple": el stock es un solo número, así que se estima qué compras siguen en el
 * almacén suponiendo que se usa primero lo más antiguo (FIFO). Se recorren las compras de la
 * más reciente a la más antigua hasta cubrir el stock actual; las que caen dentro y vencen en
 * ≤ `diasAviso` días generan alerta. Registrar una merma baja el stock y la alerta desaparece sola.
 */
export function alertasCaducidad(insumos: Insumo[], lotes: LoteCompra[], diasAviso: number, hoy = new Date()) {
  const porInsumo = new Map<string, LoteCompra[]>()
  for (const l of lotes) {
    const lista = porInsumo.get(l.insumo_id) ?? []
    lista.push(l)
    porInsumo.set(l.insumo_id, lista)
  }
  const alertas: AlertaCaducidad[] = []
  for (const insumo of insumos) {
    if (!insumo.activo || insumo.stock_actual <= 0) continue
    const compras = (porInsumo.get(insumo.id) ?? []).sort((a, b) => b.fecha.localeCompare(a.fecha))
    let restante = insumo.stock_actual
    for (const lote of compras) {
      if (restante <= 0) break
      const enStock = Math.min(lote.cantidad, restante)
      restante -= enStock
      if (!lote.caduca) continue
      const dias = diasHasta(lote.caduca, hoy)
      if (dias <= diasAviso) alertas.push({ insumo, lote, dias, cantidad: enStock })
    }
  }
  return alertas.sort((a, b) => a.dias - b.dias)
}

export function textoCaducidad(dias: number) {
  if (dias < 0) return dias === -1 ? 'caducó ayer' : `caducó hace ${-dias} días`
  if (dias === 0) return 'caduca hoy'
  if (dias === 1) return 'caduca mañana'
  return `caduca en ${dias} días`
}
