import { precioDesdeCosto, type Costeo } from '@/lib/costeo'
import type { Combo, ComboItem, Configuracion, Insumo, Receta } from '@/types/db'

export interface LineaCombo {
  item: Pick<ComboItem, 'receta_id' | 'insumo_id' | 'cantidad'>
  nombre: string
  unidad: string
  costo: number
  /** Precio de venta por separado (solo productos/recetas). */
  precioSeparado: number
}

export interface CosteoCombo {
  lineas: LineaCombo[]
  costo: number
  piezas: number
  precioSugerido: number
  precioVenta: number
  precioEsManual: boolean
  precioSeparado: number
  ganancia: number
  margen: number
  /** Ahorro del cliente vs. comprar todo por separado. */
  ahorro: number
}

/** Costo = Σ costo por pieza de cada receta × cantidad + Σ empaques (costo unitario × cantidad). */
export function costearCombo(
  combo: Pick<Combo, 'precio_venta'> & { combo_items: Pick<ComboItem, 'receta_id' | 'insumo_id' | 'cantidad'>[] },
  recetasPorId: Map<string, Receta>,
  costeos: Map<string, Costeo>,
  insumosPorId: Map<string, Insumo>,
  config: Configuracion,
): CosteoCombo {
  const lineas: LineaCombo[] = combo.combo_items.map((item) => {
    if (item.receta_id) {
      const r = recetasPorId.get(item.receta_id)
      const c = costeos.get(item.receta_id)
      return {
        item,
        nombre: r?.nombre ?? 'Receta eliminada',
        unidad: r?.unidad_rendimiento ?? 'pzas',
        costo: (c?.costoUnitario ?? 0) * item.cantidad,
        precioSeparado: (c?.precioVenta ?? 0) * item.cantidad,
      }
    }
    const ins = item.insumo_id ? insumosPorId.get(item.insumo_id) : undefined
    return {
      item,
      nombre: ins?.nombre ?? 'Insumo eliminado',
      unidad: ins?.unidad ?? 'pza',
      costo: (ins?.costo_unitario ?? 0) * item.cantidad,
      precioSeparado: 0,
    }
  })
  const costo = lineas.reduce((s, l) => s + l.costo, 0)
  const piezas = lineas.filter((l) => l.item.receta_id).reduce((s, l) => s + l.item.cantidad, 0)
  const precioSugerido = precioDesdeCosto(costo, config.margen_objetivo, config.modo_margen)
  const precioEsManual = combo.precio_venta !== null && combo.precio_venta !== undefined
  const precioVenta = precioEsManual ? (combo.precio_venta as number) : precioSugerido
  const precioSeparado = lineas.reduce((s, l) => s + l.precioSeparado, 0)
  const ganancia = precioVenta - costo
  return {
    lineas,
    costo,
    piezas,
    precioSugerido,
    precioVenta,
    precioEsManual,
    precioSeparado,
    ganancia,
    margen: precioVenta > 0 ? (ganancia / precioVenta) * 100 : 0,
    ahorro: precioSeparado > 0 ? precioSeparado - precioVenta : 0,
  }
}
