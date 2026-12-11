import type { UnidadBase } from '@/types/db'

export const UNIDADES_BASE: { value: UnidadBase; label: string }[] = [
  { value: 'g', label: 'Peso (gramos)' },
  { value: 'ml', label: 'Volumen (mililitros)' },
  { value: 'pza', label: 'Piezas' },
]

export interface UnidadEntrada {
  value: string
  factor: number // cuántas unidades base equivale 1 de esta unidad
}

/** Unidades en que puedes escribir cantidades; se convierten a la unidad base. */
export const UNIDADES_ENTRADA: Record<UnidadBase, UnidadEntrada[]> = {
  g: [
    { value: 'g', factor: 1 },
    { value: 'kg', factor: 1000 },
    { value: 'lb', factor: 453.592 },
    { value: 'oz', factor: 28.3495 },
  ],
  ml: [
    { value: 'ml', factor: 1 },
    { value: 'l', factor: 1000 },
    { value: 'taza', factor: 240 },
    { value: 'cda', factor: 15 },
    { value: 'cdta', factor: 5 },
  ],
  pza: [
    { value: 'pza', factor: 1 },
    { value: 'docena', factor: 12 },
  ],
}

export function factorDe(base: UnidadBase, unidad: string): number {
  return UNIDADES_ENTRADA[base].find((u) => u.value === unidad)?.factor ?? 1
}

export function aBase(cantidad: number, base: UnidadBase, unidad: string): number {
  return cantidad * factorDe(base, unidad)
}

/** Elige una unidad cómoda para mostrar/editar una cantidad base (1000 g -> 1 kg). */
export function unidadComoda(cantidadBase: number, base: UnidadBase): { valor: number; unidad: string } {
  if (base === 'g' && cantidadBase >= 1000 && cantidadBase % 100 === 0) return { valor: cantidadBase / 1000, unidad: 'kg' }
  if (base === 'ml' && cantidadBase >= 1000 && cantidadBase % 100 === 0) return { valor: cantidadBase / 1000, unidad: 'l' }
  return { valor: cantidadBase, unidad: base }
}
