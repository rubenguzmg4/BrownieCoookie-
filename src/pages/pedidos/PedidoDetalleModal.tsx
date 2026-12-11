import { useState } from 'react'
import { Link } from 'react-router'
import {
  Ban,
  Bike,
  Check,
  Copy,
  Gift,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Store,
  Trash2,
  Undo2,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { useConfig } from '@/api/config'
import {
  useCambiarEstadoPedido,
  useEliminarPago,
  useEliminarPedido,
  useProducirPedido,
  useRevertirProduccionPedido,
} from '@/api/pedidos'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { useFormat } from '@/hooks/useFormat'
import {
  ESTADOS_PEDIDO,
  estaAtrasado,
  METODOS_PAGO,
  mensajePedido,
  ORDEN_ESTADOS,
  TIPOS_PAGO,
  totalesPedido,
  whatsappUrl,
} from '@/lib/pedidos'
import { cn } from '@/lib/utils'
import type { EstadoPedido, Pedido } from '@/types/db'
import { EstadoPagoBadge, EstadoPedidoBadge } from './PedidoCard'
import { PagoModal } from './PagoModal'

export function PedidoDetalleModal({
  pedido: p,
  onClose,
  onEditar,
  onRepetir,
}: {
  pedido: Pedido
  onClose: () => void
  onEditar: () => void
  onRepetir: () => void
}) {
  const f = useFormat()
  const { config } = useConfig()
  const cambiar = useCambiarEstadoPedido()
  const eliminar = useEliminarPedido()
  const eliminarPago = useEliminarPago()
  const producir = useProducirPedido()
  const revertir = useRevertirProduccionPedido()
  const [pago, setPago] = useState<'pago' | 'propina' | null>(null)

  const t = totalesPedido(p)
  const atrasado = estaAtrasado(p)
  const fechaTxt = `${new Intl.DateTimeFormat(f.locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(
    new Date(p.fecha_entrega),
  )}, ${new Intl.DateTimeFormat(f.locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(p.fecha_entrega))}`
  const tieneRecetas = p.pedido_items.some((it) => it.receta_id || it.combo_id)
  const wa = whatsappUrl(p.cliente?.telefono, config.prefijo_telefono, mensajePedido(p, config.nombre_negocio, f.money, fechaTxt))

  const descontar = () =>
    producir.mutate(p.id, {
      onSuccess: (n) => toast.success(`Insumos descontados (${n} ${n === 1 ? 'receta' : 'recetas'})`),
    })

  const cambiarEstado = (estado: EstadoPedido) => {
    if (estado === p.estado) return
    cambiar.mutate(
      { id: p.id, estado },
      {
        onSuccess: () => {
          if (estado === 'entregado' && t.saldo > 0) toast.warning(`Entregado. Queda por cobrar ${f.money(t.saldo)}`)
          else toast.success(`Estado: ${ESTADOS_PEDIDO[estado].label}`)
          if ((estado === 'listo' || estado === 'entregado') && tieneRecetas && !p.stock_descontado) {
            if (confirm('¿Descontar ahora del inventario los insumos de este pedido?')) descontar()
          }
        },
      },
    )
  }

  const borrar = () => {
    const aviso = p.stock_descontado ? '\n\nLos insumos ya descontados NO se devolverán (usa "Revertir" antes si lo necesitas).' : ''
    if (!confirm(`¿Eliminar el pedido #${p.numero} con sus pagos? Si solo no se hará, mejor márcalo como cancelado.${aviso}`)) return
    eliminar.mutate(p.id, {
      onSuccess: () => {
        toast.success('Pedido eliminado')
        onClose()
      },
    })
  }

  const copiarResumen = async () => {
    try {
      await navigator.clipboard.writeText(mensajePedido(p, config.nombre_negocio, f.money, fechaTxt))
      toast.success('Resumen copiado')
    } catch {
      toast.error('No se pudo copiar')
    }
  }

  return (
    <>
      <Modal
        open={!pago}
        onClose={onClose}
        size="lg"
        title={
          <span className="flex flex-wrap items-center gap-2">
            Pedido #{p.numero}
            <EstadoPedidoBadge pedido={p} />
            <EstadoPagoBadge pedido={p} />
            {atrasado && <Badge tono="danger">Atrasado</Badge>}
          </span>
        }
        footer={
          <div className="flex w-full flex-wrap justify-between gap-2">
            <Button variant="ghost" className="text-red-600 hover:bg-red-50" onClick={borrar}>
              <Trash2 /> Eliminar
            </Button>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={onRepetir}>
                <RotateCcw /> Repetir
              </Button>
              <Button onClick={onEditar}>
                <Pencil /> Editar
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-5">
          {/* Cliente y entrega */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-stone-50 p-4">
              <p className="text-xs text-stone-500">Cliente</p>
              <p className="mt-0.5 font-semibold text-stone-900">
                {p.cliente ? (
                  <Link to={`/clientes?cliente=${p.cliente.id}`} className="hover:underline" onClick={onClose}>
                    {p.cliente.nombre}
                  </Link>
                ) : (
                  'Sin cliente'
                )}
              </p>
              {p.cliente?.telefono && <p className="text-sm text-stone-600">{p.cliente.telefono}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                {wa && (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="size-4" /> Enviar resumen
                  </a>
                )}
                {p.cliente?.telefono && (
                  <a
                    href={`tel:${p.cliente.telefono.replace(/\s/g, '')}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-700 hover:bg-stone-50"
                  >
                    <Phone className="size-4" /> Llamar
                  </a>
                )}
                <Button size="sm" variant="ghost" onClick={copiarResumen}>
                  <Copy /> Copiar
                </Button>
              </div>
            </div>
            <div className={cn('rounded-xl p-4', atrasado ? 'bg-red-50' : 'bg-brand-50')}>
              <p className="flex items-center gap-1.5 text-xs text-stone-500">
                {p.modalidad === 'envio' ? <Bike className="size-3.5" /> : <Store className="size-3.5" />}
                {p.modalidad === 'envio' ? 'Envío a domicilio' : 'Recoge en tienda'}
              </p>
              <p className={cn('mt-0.5 font-semibold first-letter:uppercase', atrasado ? 'text-red-700' : 'text-stone-900')}>{fechaTxt}</p>
              {p.direccion && <p className="text-sm text-stone-600">{p.direccion}</p>}
              {p.entregado_at && <p className="mt-1 text-xs text-stone-500">Entregado el {f.fecha(p.entregado_at)}</p>}
            </div>
          </div>

          {/* Estado */}
          <div>
            <p className="mb-2 text-sm font-semibold text-stone-900">Estado de entrega</p>
            <div className="flex flex-wrap gap-2">
              {ORDEN_ESTADOS.map((e, i) => {
                const actual = ORDEN_ESTADOS.indexOf(p.estado)
                const hecho = p.estado !== 'cancelado' && i <= actual
                return (
                  <button
                    key={e}
                    disabled={cambiar.isPending}
                    onClick={() => cambiarEstado(e)}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition',
                      p.estado === e
                        ? 'border-brand-700 bg-brand-700 text-white'
                        : hecho
                          ? 'border-brand-200 bg-brand-50 text-brand-800'
                          : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300',
                    )}
                  >
                    {hecho && <Check className="size-3.5" />}
                    {ESTADOS_PEDIDO[e].label}
                  </button>
                )
              })}
              {p.estado === 'cancelado' ? (
                <Button size="sm" variant="outline" onClick={() => cambiarEstado('pendiente')}>
                  <Undo2 /> Reactivar
                </Button>
              ) : (
                <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => cambiarEstado('cancelado')}>
                  <Ban /> Cancelar pedido
                </Button>
              )}
            </div>
          </div>

          {/* Productos y totales */}
          <div className="overflow-hidden rounded-xl border border-stone-200">
            <table className="w-full text-sm">
              <thead className="bg-stone-50 text-left text-xs text-stone-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Producto</th>
                  <th className="px-3 py-2 text-right font-medium">Cant.</th>
                  <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Precio</th>
                  <th className="px-3 py-2 text-right font-medium">Importe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {p.pedido_items.map((it) => (
                  <tr key={it.id}>
                    <td className="px-3 py-2 text-stone-800">{it.descripcion}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{f.num(it.cantidad)}</td>
                    <td className="hidden px-3 py-2 text-right text-stone-600 tabular-nums sm:table-cell">{f.money(it.precio_unitario)}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">{f.money(it.cantidad * it.precio_unitario)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-stone-50/60 text-sm">
                {(p.descuento > 0 || p.costo_envio > 0) && (
                  <FilaTotal label="Subtotal" valor={f.money(t.subtotal)} />
                )}
                {p.descuento > 0 && <FilaTotal label="Descuento" valor={`−${f.money(p.descuento)}`} />}
                {p.costo_envio > 0 && <FilaTotal label="Envío" valor={f.money(p.costo_envio)} />}
                <FilaTotal label="Total" valor={f.money(t.total)} fuerte />
              </tfoot>
            </table>
          </div>

          {p.notas && <p className="rounded-xl bg-amber-50/70 px-4 py-3 text-sm whitespace-pre-wrap text-stone-700">{p.notas}</p>}

          {/* Pagos */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-stone-900">Pagos</p>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setPago('propina')}>
                  <Gift /> Propina
                </Button>
                {t.saldo > 0 && p.estado !== 'cancelado' && (
                  <Button size="sm" onClick={() => setPago('pago')}>
                    <Plus /> Registrar pago
                  </Button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Mini label="Pagado" valor={f.money(t.pagado)} />
              <Mini label="Saldo" valor={f.money(Math.max(t.saldo, 0))} alerta={t.saldo > 0} />
              <Mini label="Propina" valor={f.money(p.propina)} />
            </div>
            {p.pagos.length > 0 && (
              <ul className="mt-2 divide-y divide-stone-100 rounded-xl border border-stone-200">
                {p.pagos.map((pg) => (
                  <li key={pg.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <Wallet className="size-4 text-stone-400" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-stone-800 tabular-nums">
                        {f.money(pg.monto)}{' '}
                        <span className="font-normal text-stone-500">
                          · {TIPOS_PAGO.find((x) => x.value === pg.tipo)?.label} · {METODOS_PAGO.find((x) => x.value === pg.metodo)?.label}
                        </span>
                      </p>
                      <p className="truncate text-xs text-stone-500">
                        {f.fecha(pg.fecha)}
                        {pg.nota && ` · ${pg.nota}`}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Eliminar pago"
                      title="Eliminar pago"
                      onClick={() => {
                        if (confirm(`¿Eliminar el pago de ${f.money(pg.monto)}?`))
                          eliminarPago.mutate(pg.id, { onSuccess: () => toast.success('Pago eliminado') })
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Rentabilidad e inventario */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-stone-50 p-4 text-sm">
              <p className="text-xs text-stone-500">Ganancia estimada</p>
              <p className={cn('mt-0.5 text-lg font-semibold tabular-nums', t.ganancia < 0 ? 'text-red-600' : 'text-stone-900')}>
                {f.money(t.ganancia)}
              </p>
              <p className="text-xs text-stone-500">
                Costo estimado {f.money(t.costo)}
                {t.total > 0 && ` · margen ${f.pct((t.ganancia / t.total) * 100)}`}
              </p>
            </div>
            {tieneRecetas && (
              <div className="rounded-xl bg-stone-50 p-4 text-sm">
                <p className="flex items-center gap-1.5 text-xs text-stone-500">
                  <Package className="size-3.5" /> Inventario
                </p>
                {p.stock_descontado ? (
                  <>
                    <p className="mt-0.5 font-medium text-emerald-700">Insumos descontados ✓</p>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="mt-1 -ml-3"
                      disabled={revertir.isPending}
                      onClick={() => {
                        if (confirm('¿Devolver al inventario los insumos de este pedido?'))
                          revertir.mutate(p.id, { onSuccess: () => toast.success('Insumos devueltos al inventario') })
                      }}
                    >
                      <Undo2 /> Revertir
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="mt-0.5 text-stone-600">Aún no se descuentan del stock.</p>
                    <Button size="sm" variant="secondary" className="mt-2" disabled={producir.isPending} onClick={descontar}>
                      Descontar insumos
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </Modal>

      {pago && <PagoModal pedido={p} soloPropina={pago === 'propina'} onClose={() => setPago(null)} />}
    </>
  )
}

function FilaTotal({ label, valor, fuerte }: { label: string; valor: string; fuerte?: boolean }) {
  return (
    <tr>
      <td colSpan={3} className={cn('px-3 py-1.5 text-right', fuerte ? 'font-semibold text-stone-900' : 'text-stone-500')}>
        {label}
      </td>
      <td className={cn('px-3 py-1.5 text-right tabular-nums', fuerte ? 'font-semibold text-stone-900' : 'text-stone-700')}>{valor}</td>
    </tr>
  )
}

function Mini({ label, valor, alerta }: { label: string; valor: string; alerta?: boolean }) {
  return (
    <div className="rounded-xl bg-stone-50 px-2 py-2.5">
      <p className="text-xs text-stone-500">{label}</p>
      <p className={cn('font-semibold tabular-nums', alerta ? 'text-red-600' : 'text-stone-900')}>{valor}</p>
    </div>
  )
}
