import { Minus, Pencil, Plus, ScanLine, Trash2, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { useEliminarInsumo, useEliminarMovimiento, useMovimientos } from '@/api/insumos'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorBox, Spinner } from '@/components/ui/feedback'
import { Modal } from '@/components/ui/modal'
import { useFormat } from '@/hooks/useFormat'
import { etiquetaCategoria, TIPOS_MOVIMIENTO } from '@/lib/catalogos'
import { cn } from '@/lib/utils'
import type { Insumo } from '@/types/db'
import { BarraStock, EstadoStockBadge } from './EstadoStockBadge'
import type { TipoManual } from './MovimientoModal'

export function InsumoDetalleModal({
  insumo,
  onClose,
  onMovimiento,
  onEditar,
}: {
  insumo: Insumo
  onClose: () => void
  onMovimiento: (tipo: TipoManual) => void
  onEditar: () => void
}) {
  const f = useFormat()
  const movimientos = useMovimientos(insumo.id)
  const eliminarMov = useEliminarMovimiento()
  const eliminarInsumo = useEliminarInsumo()

  const deshacer = (id: string) => {
    if (!confirm('¿Deshacer este movimiento? El stock se ajustará automáticamente.')) return
    eliminarMov.mutate(id, { onSuccess: () => toast.success('Movimiento deshecho') })
  }

  const eliminar = () => {
    if (!confirm(`¿Eliminar "${insumo.nombre}" y todo su historial? Esta acción no se puede deshacer.`)) return
    eliminarInsumo.mutate(insumo.id, {
      onSuccess: () => {
        toast.success('Insumo eliminado')
        onClose()
      },
    })
  }

  return (
    <Modal open onClose={onClose} size="lg" title={insumo.nombre} description={etiquetaCategoria(insumo.categoria)}>
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="col-span-2 rounded-xl bg-brand-50 p-4 sm:col-span-1">
            <p className="text-xs text-stone-500">Stock actual</p>
            <p className="mt-1 flex items-center gap-2 text-xl font-semibold text-stone-900 tabular-nums">
              {f.cantidad(insumo.stock_actual, insumo.unidad)} <EstadoStockBadge insumo={insumo} />
            </p>
            <BarraStock insumo={insumo} className="mt-2" />
          </div>
          <div className="rounded-xl bg-stone-50 p-4">
            <p className="text-xs text-stone-500">Mínimo</p>
            <p className="mt-1 font-semibold text-stone-900 tabular-nums">
              {insumo.stock_minimo > 0 ? f.cantidad(insumo.stock_minimo, insumo.unidad) : 'Sin alerta'}
            </p>
          </div>
          <div className="rounded-xl bg-stone-50 p-4">
            <p className="text-xs text-stone-500">Costo</p>
            <p className="mt-1 font-semibold text-stone-900 tabular-nums">{f.costoUnidad(insumo.costo_unitario, insumo.unidad)}</p>
            <p className="text-xs text-stone-500">
              Valor en stock: {f.money(Math.max(insumo.stock_actual, 0) * insumo.costo_unitario)}
            </p>
          </div>
        </div>

        {(insumo.proveedor || insumo.notas) && (
          <div className="space-y-1 text-sm text-stone-600">
            {insumo.proveedor && (
              <p>
                <span className="text-stone-400">Proveedor:</span> {insumo.proveedor}
              </p>
            )}
            {insumo.notas && <p className="whitespace-pre-wrap">{insumo.notas}</p>}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => onMovimiento('compra')}>
            <Plus /> Compra
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onMovimiento('consumo')}>
            <Minus /> Uso / merma
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onMovimiento('ajuste')}>
            <ScanLine /> Conteo
          </Button>
          <Button size="sm" variant="outline" onClick={onEditar}>
            <Pencil /> Editar
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-red-600 hover:bg-red-50 hover:text-red-700"
            onClick={eliminar}
            disabled={eliminarInsumo.isPending}
          >
            <Trash2 /> Eliminar
          </Button>
        </div>

        <div>
          <h3 className="mb-2 text-sm font-semibold text-stone-900">Historial</h3>
          {movimientos.isLoading ? (
            <div className="py-6 text-center">
              <Spinner className="mx-auto" />
            </div>
          ) : movimientos.error ? (
            <ErrorBox error={movimientos.error} />
          ) : !movimientos.data?.length ? (
            <EmptyState title="Sin movimientos" description="Aquí verás compras, usos y producciones." className="py-6" />
          ) : (
            <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
              {movimientos.data.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                  <Badge tono={TIPOS_MOVIMIENTO[m.tipo].tono} className="w-20 justify-center">
                    {TIPOS_MOVIMIENTO[m.tipo].label}
                  </Badge>
                  <div className="min-w-0 flex-1">
                    <p className={cn('font-medium tabular-nums', m.cantidad > 0 ? 'text-emerald-700' : 'text-stone-800')}>
                      {m.cantidad > 0 ? '+' : ''}
                      {f.cantidad(m.cantidad, insumo.unidad)}
                      {m.costo_total !== null && <span className="font-normal text-stone-500"> · {f.money(m.costo_total)}</span>}
                    </p>
                    <p className="truncate text-xs text-stone-500">
                      {f.fecha(m.fecha)}
                      {m.caduca && ` · caduca ${f.fechaCorta(`${m.caduca}T12:00`)}`}
                      {m.nota && ` · ${m.nota}`}
                    </p>
                  </div>
                  {!m.produccion_id && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Deshacer"
                      aria-label="Deshacer movimiento"
                      onClick={() => deshacer(m.id)}
                    >
                      <Undo2 />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  )
}
