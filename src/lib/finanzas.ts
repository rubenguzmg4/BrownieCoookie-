import { claveDia, totalesPedido } from '@/lib/pedidos'
import type { CategoriaGasto, Compra, Gasto, MetodoPago, Pedido } from '@/types/db'

// ---------- Periodos ----------

export type PeriodoId = 'mes' | 'mes_anterior' | '30d' | '90d' | 'anio' | 'custom'

export const PERIODOS: { value: PeriodoId; label: string }[] = [
  { value: 'mes', label: 'Este mes' },
  { value: 'mes_anterior', label: 'Mes pasado' },
  { value: '30d', label: '30 días' },
  { value: '90d', label: '90 días' },
  { value: 'anio', label: 'Este año' },
  { value: 'custom', label: 'Fechas…' },
]

/** [desde, hasta) en hora local. */
export interface Rango {
  desde: Date
  hasta: Date
}

export function rangoPeriodo(id: PeriodoId, custom?: { desde: string; hasta: string }): Rango {
  const hoy = new Date()
  const manana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1)
  switch (id) {
    case 'mes':
      return { desde: new Date(hoy.getFullYear(), hoy.getMonth(), 1), hasta: manana }
    case 'mes_anterior':
      return { desde: new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1), hasta: new Date(hoy.getFullYear(), hoy.getMonth(), 1) }
    case '30d':
      return { desde: new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 29), hasta: manana }
    case '90d':
      return { desde: new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 89), hasta: manana }
    case 'anio':
      return { desde: new Date(hoy.getFullYear(), 0, 1), hasta: manana }
    case 'custom': {
      const [y1, m1, d1] = (custom?.desde ?? claveDia(hoy)).split('-').map(Number)
      const [y2, m2, d2] = (custom?.hasta ?? claveDia(hoy)).split('-').map(Number)
      return { desde: new Date(y1, m1 - 1, d1), hasta: new Date(y2, m2 - 1, d2 + 1) }
    }
  }
}

/** Fechas tipo "YYYY-MM-DD" (gastos) se interpretan en hora local. */
export function aFecha(valor: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [y, m, d] = valor.split('-').map(Number)
    return new Date(y, m - 1, d)
  }
  return new Date(valor)
}

export function enRango(valor: string, r: Rango) {
  const d = aFecha(valor)
  return d >= r.desde && d < r.hasta
}

/** Fecha en que el pedido cuenta como venta. */
export function fechaVenta(p: Pedido) {
  return p.entregado_at ?? p.fecha_entrega
}

// ---------- Catálogos ----------

export const CATEGORIAS_GASTO: { value: CategoriaGasto; label: string }[] = [
  { value: 'servicios', label: 'Servicios (luz, gas, agua, internet)' },
  { value: 'renta', label: 'Renta' },
  { value: 'transporte', label: 'Transporte / gasolina' },
  { value: 'equipo', label: 'Equipo y utensilios' },
  { value: 'publicidad', label: 'Publicidad' },
  { value: 'sueldos', label: 'Sueldos / ayudantes' },
  { value: 'comisiones', label: 'Comisiones (tarjeta, apps)' },
  { value: 'insumos_varios', label: 'Compras fuera del inventario' },
  { value: 'otro', label: 'Otro' },
]

export function etiquetaGasto(c: CategoriaGasto) {
  return CATEGORIAS_GASTO.find((x) => x.value === c)?.label.split(' (')[0] ?? c
}

// ---------- Cálculo ----------

export interface MovimientoDinero {
  id: string
  fecha: string
  tipo: 'cobro' | 'propina' | 'compra' | 'gasto'
  concepto: string
  detalle: string
  monto: number // + entra / − sale
  pedidoId?: string
}

export interface ProductoVendido {
  clave: string
  descripcion: string
  unidades: number
  ventas: number
  costo: number
  ganancia: number
}

export interface Bucket {
  clave: string
  etiqueta: string
  ingresos: number
  egresos: number
}

export interface Finanzas {
  // Rentabilidad (pedidos entregados en el periodo)
  ventas: number
  /** Envíos cobrados (incluidos en ventas, no son ganancia). */
  envios: number
  numPedidos: number
  ticketPromedio: number
  costoVendido: number
  ganancia: number
  margen: number
  unidadesVendidas: number
  // Dinero real (caja)
  cobrado: number
  propinas: number
  compras: number
  gastos: number
  gastosFijos: number
  flujo: number
  porMetodo: { metodo: MetodoPago; monto: number }[]
  productos: ProductoVendido[]
  clientes: { id: string; nombre: string; pedidos: number; ventas: number }[]
  gastosPorCategoria: { categoria: CategoriaGasto | 'compras'; monto: number }[]
  serie: Bucket[]
  movimientos: MovimientoDinero[]
}

type Granularidad = 'dia' | 'semana' | 'mes'

function granularidad(r: Rango): Granularidad {
  const dias = (r.hasta.getTime() - r.desde.getTime()) / 86_400_000
  if (dias <= 16) return 'dia'
  if (dias <= 95) return 'semana'
  return 'mes'
}

function inicioBucket(d: Date, g: Granularidad) {
  if (g === 'dia') return new Date(d.getFullYear(), d.getMonth(), d.getDate())
  if (g === 'mes') return new Date(d.getFullYear(), d.getMonth(), 1)
  const offset = (d.getDay() + 6) % 7 // lunes
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset)
}

function siguienteBucket(d: Date, g: Granularidad) {
  if (g === 'dia') return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
  if (g === 'mes') return new Date(d.getFullYear(), d.getMonth() + 1, 1)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7)
}

function crearSerie(r: Rango, locale: string): { buckets: Bucket[]; clave: (fecha: string) => string } {
  const g = granularidad(r)
  const fmt =
    g === 'mes'
      ? new Intl.DateTimeFormat(locale, { month: 'short' })
      : new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })
  const buckets: Bucket[] = []
  for (let d = inicioBucket(r.desde, g); d < r.hasta; d = siguienteBucket(d, g)) {
    buckets.push({ clave: claveDia(d), etiqueta: fmt.format(d).replace('.', ''), ingresos: 0, egresos: 0 })
  }
  return { buckets, clave: (fecha) => claveDia(inicioBucket(aFecha(fecha), g)) }
}

export function calcularFinanzas(
  datos: { pedidos: Pedido[]; gastos: Gasto[]; compras: Compra[] },
  r: Rango,
  locale: string,
): Finanzas {
  const { buckets, clave } = crearSerie(r, locale)
  const porClave = new Map(buckets.map((b) => [b.clave, b]))
  const sumarSerie = (fecha: string, campo: 'ingresos' | 'egresos', monto: number) => {
    const b = porClave.get(clave(fecha))
    if (b) b[campo] += monto
  }

  const movimientos: MovimientoDinero[] = []
  const productos = new Map<string, ProductoVendido>()
  const clientes = new Map<string, { id: string; nombre: string; pedidos: number; ventas: number }>()
  const metodos = new Map<MetodoPago, number>()

  let ventas = 0
  let envios = 0
  let numPedidos = 0
  let costoVendido = 0
  let unidadesVendidas = 0
  let cobrado = 0
  let propinas = 0

  for (const p of datos.pedidos) {
    const cliente = p.cliente?.nombre ?? 'Sin cliente'
    // Cobros (dinero que entró, aunque el pedido se haya cancelado después)
    for (const pg of p.pagos) {
      if (!enRango(pg.fecha, r)) continue
      cobrado += pg.monto
      metodos.set(pg.metodo, (metodos.get(pg.metodo) ?? 0) + pg.monto)
      sumarSerie(pg.fecha, 'ingresos', pg.monto)
      movimientos.push({
        id: pg.id,
        fecha: pg.fecha,
        tipo: 'cobro',
        concepto: `Pedido #${p.numero} · ${cliente}`,
        detalle: `${pg.tipo === 'anticipo' ? 'Anticipo' : pg.tipo === 'abono' ? 'Abono' : 'Liquidación'} · ${pg.metodo}`,
        monto: pg.monto,
        pedidoId: p.id,
      })
    }

    if (p.estado !== 'entregado' || !enRango(fechaVenta(p), r)) continue
    const t = totalesPedido(p)
    ventas += t.total
    envios += p.costo_envio
    numPedidos++
    costoVendido += t.costo
    if (p.propina > 0) {
      propinas += p.propina
      sumarSerie(fechaVenta(p), 'ingresos', p.propina)
      movimientos.push({
        id: `${p.id}-propina`,
        fecha: fechaVenta(p),
        tipo: 'propina',
        concepto: `Propina · ${cliente}`,
        detalle: `Pedido #${p.numero}`,
        monto: p.propina,
        pedidoId: p.id,
      })
    }
    if (p.cliente_id) {
      const c = clientes.get(p.cliente_id) ?? { id: p.cliente_id, nombre: cliente, pedidos: 0, ventas: 0 }
      c.pedidos++
      c.ventas += t.total
      clientes.set(p.cliente_id, c)
    }
    // Reparte el descuento proporcionalmente entre los productos.
    const factor = t.subtotal > 0 ? (t.subtotal - p.descuento) / t.subtotal : 1
    for (const it of p.pedido_items) {
      const k = it.receta_id ?? it.descripcion.trim().toLowerCase()
      const prod = productos.get(k) ?? { clave: k, descripcion: it.descripcion, unidades: 0, ventas: 0, costo: 0, ganancia: 0 }
      const venta = it.cantidad * it.precio_unitario * factor
      const costo = it.cantidad * (it.costo_unitario ?? 0)
      prod.unidades += it.cantidad
      prod.ventas += venta
      prod.costo += costo
      prod.ganancia += venta - costo
      productos.set(k, prod)
      unidadesVendidas += it.cantidad
    }
  }

  let compras = 0
  for (const c of datos.compras) {
    if (!enRango(c.fecha, r)) continue
    compras += c.costo_total
    sumarSerie(c.fecha, 'egresos', c.costo_total)
    movimientos.push({
      id: c.id,
      fecha: c.fecha,
      tipo: 'compra',
      concepto: `Compra · ${c.insumo_nombre}`,
      detalle: c.nota ?? 'Inventario',
      monto: -c.costo_total,
    })
  }

  let gastos = 0
  let gastosFijos = 0
  const porCategoria = new Map<CategoriaGasto, number>()
  for (const g of datos.gastos) {
    if (!enRango(g.fecha, r)) continue
    gastos += g.monto
    if (g.fijo) gastosFijos += g.monto
    porCategoria.set(g.categoria, (porCategoria.get(g.categoria) ?? 0) + g.monto)
    sumarSerie(g.fecha, 'egresos', g.monto)
    movimientos.push({
      id: g.id,
      fecha: g.fecha,
      tipo: 'gasto',
      concepto: g.descripcion,
      detalle: etiquetaGasto(g.categoria),
      monto: -g.monto,
    })
  }

  const ganancia = ventas - envios - costoVendido
  const ventasProductos = ventas - envios
  const gastosPorCategoria: Finanzas['gastosPorCategoria'] = [
    ...(compras > 0 ? [{ categoria: 'compras' as const, monto: compras }] : []),
    ...[...porCategoria.entries()].map(([categoria, monto]) => ({ categoria, monto })),
  ].sort((a, b) => b.monto - a.monto)

  return {
    ventas,
    envios,
    numPedidos,
    ticketPromedio: numPedidos ? ventas / numPedidos : 0,
    costoVendido,
    ganancia,
    margen: ventasProductos > 0 ? (ganancia / ventasProductos) * 100 : 0,
    unidadesVendidas,
    cobrado,
    propinas,
    compras,
    gastos,
    gastosFijos,
    flujo: cobrado + propinas - compras - gastos,
    porMetodo: (['efectivo', 'transferencia', 'tarjeta', 'otro'] as MetodoPago[])
      .map((metodo) => ({ metodo, monto: metodos.get(metodo) ?? 0 }))
      .filter((x) => x.monto > 0),
    productos: [...productos.values()].sort((a, b) => b.ventas - a.ventas),
    clientes: [...clientes.values()].sort((a, b) => b.ventas - a.ventas),
    gastosPorCategoria,
    serie: buckets,
    movimientos: movimientos.sort((a, b) => b.fecha.localeCompare(a.fecha)),
  }
}

/** Saldo pendiente total (no depende del periodo). */
export function totalPorCobrar(pedidos: Pedido[]) {
  return pedidos.reduce((s, p) => {
    if (p.estado === 'cancelado') return s
    const t = totalesPedido(p)
    return s + Math.max(t.saldo, 0)
  }, 0)
}

// ---------- Exportar ----------

export function movimientosACsv(movs: MovimientoDinero[]) {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`
  const filas = [
    ['Fecha', 'Tipo', 'Concepto', 'Detalle', 'Monto'].join(','),
    ...movs.map((m) =>
      [claveDia(aFecha(m.fecha)), m.tipo, esc(m.concepto), esc(m.detalle), m.monto.toFixed(2)].join(','),
    ),
  ]
  // BOM para que Excel/Numbers respeten acentos
  return '﻿' + filas.join('\n')
}

// ---------- Precios ----------

export type Redondeo = 'no' | '0.5' | '1' | '5' | '10'

export function redondearPrecio(p: number, r: Redondeo) {
  if (r === 'no' || !Number.isFinite(p)) return Math.round(p * 100) / 100
  const paso = Number(r)
  return Math.ceil(p / paso - 1e-9) * paso
}
