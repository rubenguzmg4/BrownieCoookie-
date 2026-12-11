import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Convierte texto a número aceptando coma decimal (teclado iOS en español). */
export function parseNum(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const s = value.trim().replace(/\s/g, '').replace(',', '.')
  if (s === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

export function round(n: number, decimals = 2) {
  const f = 10 ** decimals
  return Math.round(n * f) / f
}

/** Número -> texto para inputs (sin ceros sobrantes). */
export function numToInput(n: number | null | undefined, decimals = 3): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return ''
  return String(round(n, decimals))
}

/** Normaliza valores numeric que vienen de PostgREST. */
export function toNum(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : 0
}

export function toNumOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export function normalizar(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

export function mensajeError(e: unknown): string {
  if (e && typeof e === 'object') {
    const err = e as { code?: string; message?: string }
    if (err.code === '23503') return 'No se puede eliminar porque está en uso (por ejemplo, en una receta).'
    if (err.code === '23505') return 'Ya existe un registro con ese nombre.'
    if (err.code === '42P01' || err.code === 'PGRST205' || err.code === 'PGRST202')
      return 'La base de datos no está preparada. Ejecuta el SQL de supabase/migrations en tu proyecto.'
    if (err.message) {
      if (err.message.includes('Invalid login credentials')) return 'Correo o contraseña incorrectos.'
      if (err.message.includes('Failed to fetch')) return 'Sin conexión con el servidor. Revisa tu internet.'
      return err.message
    }
  }
  return 'Ocurrió un error inesperado.'
}
