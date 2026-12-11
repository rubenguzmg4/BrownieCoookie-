// Tipos que reflejan las tablas de Supabase (ver supabase/migrations).

export type UnidadBase = 'g' | 'ml' | 'pza'
export type CategoriaInsumo = 'ingrediente' | 'especia' | 'material' | 'empaque' | 'utensilio'
export type TipoMovimiento = 'compra' | 'consumo' | 'produccion' | 'merma' | 'ajuste'
export type ModoMargen = 'markup' | 'margen'

export interface Insumo {
  id: string
  nombre: string
  categoria: CategoriaInsumo
  unidad: UnidadBase
  presentacion_cantidad: number
  presentacion_precio: number
  costo_unitario: number
  stock_actual: number
  stock_minimo: number
  proveedor: string | null
  notas: string | null
  activo: boolean
  created_at: string
  updated_at: string
}

export interface Movimiento {
  id: string
  insumo_id: string
  tipo: TipoMovimiento
  cantidad: number
  costo_total: number | null
  produccion_id: string | null
  nota: string | null
  fecha: string
  /** Fase 4: fecha de caducidad (solo compras), YYYY-MM-DD. */
  caduca: string | null
}

export interface RecetaItem {
  id: string
  receta_id: string
  insumo_id: string
  cantidad: number
  orden: number
}

export interface Receta {
  id: string
  nombre: string
  categoria: string
  descripcion: string | null
  rendimiento: number
  unidad_rendimiento: string
  tiempo_min: number
  pasos: string | null
  notas: string | null
  precio_venta: number | null
  margen_objetivo: number | null
  /** Fase 3: precio de referencia de la competencia, por unidad. */
  precio_mercado: number | null
  /** Fase 4: ruta en el bucket "fotos" (<user_id>/recetas/…). */
  foto_path: string | null
  activo: boolean
  created_at: string
  updated_at: string
  receta_items: RecetaItem[]
}

export interface Produccion {
  id: string
  receta_id: string | null
  receta_nombre: string
  lotes: number
  unidades: number
  costo_insumos: number
  nota: string | null
  fecha: string
}

export interface Configuracion {
  nombre_negocio: string
  moneda: string
  tarifa_hora: number
  porcentaje_indirectos: number
  margen_objetivo: number
  modo_margen: ModoMargen
  /** Código de país para WhatsApp, p. ej. "52" (México). Vacío = el teléfono ya lo incluye. */
  prefijo_telefono: string
  /** Fase 3: renta, internet, etc. al mes (para punto de equilibrio). */
  gastos_fijos_mensuales: number
  meta_ganancia_mensual: number
  /** Fase 4 */
  dias_aviso_caducidad: number
  zona_horaria: string
  aviso_hora: number
  avisos: PreferenciasAvisos
}

export interface PreferenciasAvisos {
  resumen: boolean
  recordatorio: boolean
  stock: boolean
  caducidad: boolean
  cobrar: boolean
  cumpleanos: boolean
}

// ---------- Fase 4 ----------

export interface ComboItem {
  id: string
  combo_id: string
  receta_id: string | null
  insumo_id: string | null
  cantidad: number
  orden: number
}

export interface Combo {
  id: string
  nombre: string
  descripcion: string | null
  precio_venta: number | null
  activo: boolean
  created_at: string
  updated_at: string
  combo_items: ComboItem[]
}

/** Compra de insumo (con o sin caducidad) para estimar qué lotes siguen en stock. */
export interface LoteCompra {
  id: string
  insumo_id: string
  cantidad: number
  caduca: string | null // YYYY-MM-DD
  fecha: string
}

// ---------- Fase 3 ----------

export type CategoriaGasto =
  | 'servicios'
  | 'transporte'
  | 'equipo'
  | 'publicidad'
  | 'renta'
  | 'sueldos'
  | 'comisiones'
  | 'insumos_varios'
  | 'otro'

export interface Gasto {
  id: string
  fecha: string // YYYY-MM-DD
  categoria: CategoriaGasto
  descripcion: string
  monto: number
  metodo: MetodoPago
  fijo: boolean
  nota: string | null
  created_at: string
}

/** Compra de insumo (movimiento tipo "compra" con costo). */
export interface Compra {
  id: string
  insumo_id: string
  insumo_nombre: string
  unidad: UnidadBase
  cantidad: number
  costo_total: number
  fecha: string
  nota: string | null
}

// ---------- Fase 2 ----------

export type EstadoPedido = 'pendiente' | 'en_preparacion' | 'listo' | 'entregado' | 'cancelado'
export type Modalidad = 'recoge' | 'envio'
export type TipoPago = 'anticipo' | 'abono' | 'liquidacion'
export type MetodoPago = 'efectivo' | 'transferencia' | 'tarjeta' | 'otro'

export interface Cliente {
  id: string
  nombre: string
  telefono: string | null
  notas: string | null
  cumpleanos: string | null // YYYY-MM-DD
  created_at: string
  updated_at: string
}

export interface PedidoItem {
  id: string
  pedido_id: string
  receta_id: string | null
  combo_id: string | null
  descripcion: string
  cantidad: number
  precio_unitario: number
  costo_unitario: number | null
  orden: number
}

export interface Pago {
  id: string
  pedido_id: string
  monto: number
  tipo: TipoPago
  metodo: MetodoPago
  fecha: string
  nota: string | null
}

export interface Pedido {
  id: string
  numero: number
  cliente_id: string | null
  cliente: Pick<Cliente, 'id' | 'nombre' | 'telefono'> | null
  fecha_entrega: string
  estado: EstadoPedido
  modalidad: Modalidad
  direccion: string | null
  descuento: number
  costo_envio: number
  propina: number
  notas: string | null
  stock_descontado: boolean
  entregado_at: string | null
  created_at: string
  updated_at: string
  pedido_items: PedidoItem[]
  pagos: Pago[]
}
