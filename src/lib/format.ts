import type { UnidadBase } from '@/types/db'

export const MONEDAS = [
  { code: 'MXN', label: 'Peso mexicano (MXN)', locale: 'es-MX' },
  { code: 'USD', label: 'Dólar estadounidense (USD)', locale: 'es-US' },
  { code: 'CLP', label: 'Peso chileno (CLP)', locale: 'es-CL' },
  { code: 'COP', label: 'Peso colombiano (COP)', locale: 'es-CO' },
  { code: 'PEN', label: 'Sol peruano (PEN)', locale: 'es-PE' },
  { code: 'ARS', label: 'Peso argentino (ARS)', locale: 'es-AR' },
  { code: 'GTQ', label: 'Quetzal (GTQ)', locale: 'es-GT' },
  { code: 'DOP', label: 'Peso dominicano (DOP)', locale: 'es-DO' },
  { code: 'CRC', label: 'Colón costarricense (CRC)', locale: 'es-CR' },
  { code: 'UYU', label: 'Peso uruguayo (UYU)', locale: 'es-UY' },
  { code: 'BOB', label: 'Boliviano (BOB)', locale: 'es-BO' },
  { code: 'VES', label: 'Bolívar (VES)', locale: 'es-VE' },
  { code: 'EUR', label: 'Euro (EUR)', locale: 'es-ES' },
]

export interface Formateadores {
  locale: string
  money: (n: number) => string
  /** Moneda abreviada para ejes de gráficas (p. ej. $1.2 k). */
  moneyCorto: (n: number) => string
  num: (n: number, decimales?: number) => string
  pct: (n: number) => string
  cantidad: (n: number, unidad: UnidadBase) => string
  costoUnidad: (costoUnitario: number, unidad: UnidadBase) => string
  fecha: (iso: string) => string
  fechaCorta: (iso: string) => string
}

export function crearFormateadores(moneda: string): Formateadores {
  const locale = MONEDAS.find((m) => m.code === moneda)?.locale ?? 'es-MX'
  let moneyFmt: Intl.NumberFormat
  try {
    moneyFmt = new Intl.NumberFormat(locale, { style: 'currency', currency: moneda })
  } catch {
    moneyFmt = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' })
  }
  let cortoFmt: Intl.NumberFormat
  try {
    cortoFmt = new Intl.NumberFormat(locale, { style: 'currency', currency: moneda, notation: 'compact', maximumFractionDigits: 1 })
  } catch {
    cortoFmt = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 })
  }
  const numFmts = new Map<number, Intl.NumberFormat>()
  const num = (n: number, decimales = 2) => {
    let f = numFmts.get(decimales)
    if (!f) {
      f = new Intl.NumberFormat(locale, { maximumFractionDigits: decimales })
      numFmts.set(decimales, f)
    }
    return f.format(n)
  }
  const fechaFmt = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
  const fechaCortaFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })

  return {
    locale,
    money: (n) => moneyFmt.format(Number.isFinite(n) ? n : 0),
    moneyCorto: (n) => cortoFmt.format(Number.isFinite(n) ? n : 0),
    num,
    pct: (n) => `${num(Number.isFinite(n) ? n : 0, 1)} %`,
    cantidad: (n, unidad) => {
      const abs = Math.abs(n)
      if (unidad === 'g' && abs >= 1000) return `${num(n / 1000, 2)} kg`
      if (unidad === 'ml' && abs >= 1000) return `${num(n / 1000, 2)} l`
      return `${num(n, unidad === 'pza' ? 2 : 1)} ${unidad}`
    },
    costoUnidad: (c, unidad) =>
      unidad === 'pza' ? `${moneyFmt.format(c)} / pza` : `${moneyFmt.format(c * 1000)} / ${unidad === 'g' ? 'kg' : 'l'}`,
    fecha: (iso) => fechaFmt.format(new Date(iso)),
    fechaCorta: (iso) => fechaCortaFmt.format(new Date(iso)),
  }
}
