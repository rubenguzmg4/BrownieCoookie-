import type { CategoriaInsumo, TipoMovimiento } from '@/types/db'

export const CATEGORIAS_INSUMO: { value: CategoriaInsumo; label: string; plural: string }[] = [
  { value: 'ingrediente', label: 'Ingrediente', plural: 'Ingredientes' },
  { value: 'especia', label: 'Especia / saborizante', plural: 'Especias' },
  { value: 'material', label: 'Material de cocina', plural: 'Materiales' },
  { value: 'empaque', label: 'Empaque', plural: 'Empaques' },
  { value: 'utensilio', label: 'Utensilio / equipo', plural: 'Utensilios' },
]

export function etiquetaCategoria(c: CategoriaInsumo) {
  return CATEGORIAS_INSUMO.find((x) => x.value === c)?.label ?? c
}

/** Ingredientes y especias forman el "costo de ingredientes"; el resto, empaque/materiales. */
export function esIngrediente(c: CategoriaInsumo) {
  return c === 'ingrediente' || c === 'especia'
}

export type Tono = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info'

export const TIPOS_MOVIMIENTO: Record<TipoMovimiento, { label: string; tono: Tono }> = {
  compra: { label: 'Compra', tono: 'success' },
  consumo: { label: 'Uso', tono: 'info' },
  produccion: { label: 'Producción', tono: 'brand' },
  merma: { label: 'Merma', tono: 'danger' },
  ajuste: { label: 'Ajuste', tono: 'neutral' },
}

export const UNIDADES_RENDIMIENTO = ['piezas', 'porciones', 'galletas', 'rebanadas', 'cajas', 'unidades']

export const CATEGORIAS_RECETA_SUGERIDAS = [
  'Galletas',
  'Brownies',
  'Pasteles',
  'Cupcakes',
  'Postres fríos',
  'Panes',
  'Rellenos y coberturas',
]
