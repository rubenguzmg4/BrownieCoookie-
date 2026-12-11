import type { Insumo } from '@/types/db'

export type EstadoStock = 'agotado' | 'bajo' | 'ok'

export function estadoStock(i: Pick<Insumo, 'stock_actual' | 'stock_minimo'>): EstadoStock {
  if (i.stock_actual <= 0) return 'agotado'
  if (i.stock_minimo > 0 && i.stock_actual <= i.stock_minimo) return 'bajo'
  return 'ok'
}

/** Genera alerta: activo, con mínimo definido y en o por debajo del mínimo. */
export function requiereReposicion(i: Insumo) {
  return i.activo && i.stock_minimo > 0 && i.stock_actual <= i.stock_minimo
}

/** Cantidad sugerida a comprar para volver a tener el doble del mínimo. */
export function sugerenciaCompra(i: Insumo) {
  return Math.max(i.stock_minimo * 2 - i.stock_actual, 0)
}

/** 0..1 para la barra de stock (el 100% visual es el doble del mínimo). */
export function nivelStock(i: Insumo) {
  if (i.stock_minimo <= 0) return i.stock_actual > 0 ? 1 : 0
  return Math.max(0, Math.min(1, i.stock_actual / (i.stock_minimo * 2)))
}
