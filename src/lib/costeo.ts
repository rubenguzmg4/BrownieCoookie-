import { esIngrediente } from '@/lib/catalogos'
import type { Configuracion, Insumo, ModoMargen, Receta } from '@/types/db'

export interface LineaCosto {
  insumo_id: string
  insumo: Insumo | undefined
  cantidad: number // ya multiplicada por lotes, en unidad base
  costo: number
}

export interface Costeo {
  lotes: number
  unidades: number
  lineas: LineaCosto[]
  costoIngredientes: number
  costoEmpaque: number
  costoInsumos: number
  manoObra: number
  indirectos: number
  costoTotal: number
  costoUnitario: number
  margenObjetivo: number
  modo: ModoMargen
  precioSugerido: number
  precioVenta: number
  precioEsManual: boolean
  gananciaUnidad: number
  gananciaTotal: number
  /** % de ganancia sobre el precio de venta */
  margenReal: number
  /** % de ganancia sobre el costo (lo que "ganas sobre tu inversión") */
  markupReal: number
}

/**
 * markup: precio = costo × (1 + %)        → "gano 30% sobre lo que invertí"
 * margen: precio = costo ÷ (1 − %)        → "30% de cada venta es ganancia"
 */
export function precioDesdeCosto(costo: number, porcentaje: number, modo: ModoMargen) {
  if (modo === 'margen') {
    const p = Math.min(Math.max(porcentaje, 0), 95)
    return costo / (1 - p / 100)
  }
  return costo * (1 + Math.max(porcentaje, 0) / 100)
}

type RecetaCosteable = Pick<Receta, 'rendimiento' | 'tiempo_min' | 'precio_venta' | 'margen_objetivo'>

export function costearReceta(
  receta: RecetaCosteable,
  items: { insumo_id: string; cantidad: number }[],
  insumosPorId: Map<string, Insumo>,
  config: Configuracion,
  lotes = 1,
): Costeo {
  const l = lotes > 0 ? lotes : 1
  const lineas: LineaCosto[] = items.map((it) => {
    const insumo = insumosPorId.get(it.insumo_id)
    const cantidad = it.cantidad * l
    return { insumo_id: it.insumo_id, insumo, cantidad, costo: insumo ? cantidad * insumo.costo_unitario : 0 }
  })

  let costoIngredientes = 0
  let costoEmpaque = 0
  for (const ln of lineas) {
    if (!ln.insumo || esIngrediente(ln.insumo.categoria)) costoIngredientes += ln.costo
    else costoEmpaque += ln.costo
  }
  const costoInsumos = costoIngredientes + costoEmpaque
  const manoObra = ((receta.tiempo_min * l) / 60) * config.tarifa_hora
  const indirectos = costoInsumos * (config.porcentaje_indirectos / 100)
  const costoTotal = costoInsumos + manoObra + indirectos
  const unidades = receta.rendimiento * l
  const costoUnitario = unidades > 0 ? costoTotal / unidades : 0

  const margenObjetivo = receta.margen_objetivo ?? config.margen_objetivo
  const precioSugerido = precioDesdeCosto(costoUnitario, margenObjetivo, config.modo_margen)
  const precioEsManual = receta.precio_venta !== null && receta.precio_venta !== undefined
  const precioVenta = precioEsManual ? (receta.precio_venta as number) : precioSugerido
  const gananciaUnidad = precioVenta - costoUnitario

  return {
    lotes: l,
    unidades,
    lineas,
    costoIngredientes,
    costoEmpaque,
    costoInsumos,
    manoObra,
    indirectos,
    costoTotal,
    costoUnitario,
    margenObjetivo,
    modo: config.modo_margen,
    precioSugerido,
    precioVenta,
    precioEsManual,
    gananciaUnidad,
    gananciaTotal: gananciaUnidad * unidades,
    margenReal: precioVenta > 0 ? (gananciaUnidad / precioVenta) * 100 : 0,
    markupReal: costoUnitario > 0 ? (gananciaUnidad / costoUnitario) * 100 : 0,
  }
}
