import type { Tono } from '@/lib/catalogos'
import type { EstadoPedido, MetodoPago, Pedido, TipoPago } from '@/types/db'

export const ESTADOS_PEDIDO: Record<
  EstadoPedido,
  { label: string; tono: Tono; siguiente?: EstadoPedido; accion?: string; dot: string }
> = {
  pendiente: { label: 'Pendiente', tono: 'neutral', siguiente: 'en_preparacion', accion: 'Empezar', dot: 'bg-stone-400' },
  en_preparacion: { label: 'En preparación', tono: 'info', siguiente: 'listo', accion: 'Marcar listo', dot: 'bg-sky-500' },
  listo: { label: 'Listo', tono: 'brand', siguiente: 'entregado', accion: 'Entregar', dot: 'bg-brand-500' },
  entregado: { label: 'Entregado', tono: 'success', dot: 'bg-emerald-500' },
  cancelado: { label: 'Cancelado', tono: 'danger', dot: 'bg-red-400' },
}

export const ORDEN_ESTADOS: EstadoPedido[] = ['pendiente', 'en_preparacion', 'listo', 'entregado']

export const METODOS_PAGO: { value: MetodoPago; label: string }[] = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'tarjeta', label: 'Tarjeta' },
  { value: 'otro', label: 'Otro' },
]

export const TIPOS_PAGO: { value: TipoPago; label: string }[] = [
  { value: 'anticipo', label: 'Anticipo' },
  { value: 'abono', label: 'Abono' },
  { value: 'liquidacion', label: 'Liquidación' },
]

export type EstadoPago = 'sin_pago' | 'parcial' | 'pagado'

export const ESTADOS_PAGO: Record<EstadoPago, { label: string; tono: Tono }> = {
  sin_pago: { label: 'Sin pago', tono: 'warning' },
  parcial: { label: 'Con anticipo', tono: 'info' },
  pagado: { label: 'Pagado', tono: 'success' },
}

export interface Totales {
  subtotal: number
  total: number
  pagado: number
  saldo: number
  costo: number
  /** Ganancia estimada = total − costo − envío (el envío se considera un gasto pasado al cliente). */
  ganancia: number
  estadoPago: EstadoPago
  /** Entregado pero con saldo pendiente. */
  porCobrar: boolean
  activo: boolean
}

export function totalesPedido(p: Pedido): Totales {
  const subtotal = p.pedido_items.reduce((s, it) => s + it.cantidad * it.precio_unitario, 0)
  const costo = p.pedido_items.reduce((s, it) => s + it.cantidad * (it.costo_unitario ?? 0), 0)
  const total = Math.max(subtotal - p.descuento + p.costo_envio, 0)
  const pagado = p.pagos.reduce((s, pg) => s + pg.monto, 0)
  const saldo = Math.round((total - pagado) * 100) / 100
  const estadoPago: EstadoPago = pagado <= 0 ? (total <= 0 ? 'pagado' : 'sin_pago') : saldo <= 0 ? 'pagado' : 'parcial'
  return {
    subtotal,
    total,
    pagado,
    saldo,
    costo,
    ganancia: total - p.costo_envio - costo,
    estadoPago,
    porCobrar: p.estado === 'entregado' && saldo > 0,
    activo: p.estado === 'pendiente' || p.estado === 'en_preparacion' || p.estado === 'listo',
  }
}

/** Tipo de pago sugerido según lo que ya se pagó. */
export function tipoPagoSugerido(p: Pedido, monto: number): TipoPago {
  const { saldo } = totalesPedido(p)
  if (monto >= saldo) return 'liquidacion'
  return p.pagos.length === 0 ? 'anticipo' : 'abono'
}

// ---------- Fechas (siempre en hora local del dispositivo) ----------

/** YYYY-MM-DD local. */
export function claveDia(d: Date | string) {
  const x = typeof d === 'string' ? new Date(d) : d
  const m = String(x.getMonth() + 1).padStart(2, '0')
  const day = String(x.getDate()).padStart(2, '0')
  return `${x.getFullYear()}-${m}-${day}`
}

export function sumarDias(d: Date, n: number) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export function inicioDelDia(d = new Date()) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

export function etiquetaDia(clave: string, locale: string) {
  const hoy = claveDia(new Date())
  if (clave === hoy) return 'Hoy'
  if (clave === claveDia(sumarDias(new Date(), 1))) return 'Mañana'
  if (clave === claveDia(sumarDias(new Date(), -1))) return 'Ayer'
  const [y, m, d] = clave.split('-').map(Number)
  const txt = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(y, m - 1, d))
  return txt.charAt(0).toUpperCase() + txt.slice(1)
}

export function hora(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
}

/** Separa un ISO en fecha y hora locales para inputs date/time. */
export function aInputsFecha(iso: string) {
  const d = new Date(iso)
  return { fecha: claveDia(d), hora: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
}

export function desdeInputsFecha(fecha: string, horaTxt: string) {
  return new Date(`${fecha}T${horaTxt || '12:00'}`).toISOString()
}

export function estaAtrasado(p: Pedido) {
  return (p.estado === 'pendiente' || p.estado === 'en_preparacion' || p.estado === 'listo') && new Date(p.fecha_entrega) < new Date()
}

// ---------- Texto y WhatsApp ----------

export function resumenItems(p: Pedido, max = 3) {
  const partes = p.pedido_items.map((it) => `${formatearCantidad(it.cantidad)} ${it.descripcion}`)
  return partes.length > max ? `${partes.slice(0, max).join(', ')} y ${partes.length - max} más` : partes.join(', ')
}

function formatearCantidad(n: number) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100)
}

/** Enlace wa.me. Si el teléfono no trae código de país y hay prefijo configurado, se agrega. */
export function whatsappUrl(telefono: string | null | undefined, prefijo: string, texto?: string) {
  if (!telefono) return null
  let num = telefono.replace(/\D/g, '')
  const pref = prefijo.replace(/\D/g, '')
  if (!num) return null
  if (telefono.trim().startsWith('+')) {
    // ya incluye código de país
  } else if (pref && !num.startsWith(pref)) {
    num = pref + num
  }
  return `https://wa.me/${num}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`
}

export function mensajePedido(
  p: Pedido,
  negocio: string,
  money: (n: number) => string,
  fechaTxt: string,
): string {
  const t = totalesPedido(p)
  const lineas = [
    `Hola ${p.cliente?.nombre ?? ''} 👋, te comparto el resumen de tu pedido #${p.numero} en ${negocio}:`,
    '',
    ...p.pedido_items.map(
      (it) => `• ${formatearCantidad(it.cantidad)} × ${it.descripcion} — ${money(it.cantidad * it.precio_unitario)}`,
    ),
  ]
  if (p.descuento > 0) lineas.push(`Descuento: −${money(p.descuento)}`)
  if (p.costo_envio > 0) lineas.push(`Envío: ${money(p.costo_envio)}`)
  lineas.push(`Total: ${money(t.total)}`)
  if (t.pagado > 0) lineas.push(`Pagado: ${money(t.pagado)}`)
  if (t.saldo > 0) lineas.push(`Pendiente: ${money(t.saldo)}`)
  lineas.push('', `📅 ${p.modalidad === 'envio' ? 'Entrega' : 'Recoges'}: ${fechaTxt}`)
  if (p.modalidad === 'envio' && p.direccion) lineas.push(`📍 ${p.direccion}`)
  lineas.push('', '¡Gracias por tu pedido!')
  return lineas.join('\n')
}
