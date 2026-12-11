import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, ArrowLeft, CheckCircle2, ChefHat, Clock, Copy, Flame, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useActualizarPrecioReceta, useEliminarReceta } from '@/api/recetas'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { NumberInput } from '@/components/ui/form'
import { useFormat } from '@/hooks/useFormat'
import { costearReceta } from '@/lib/costeo'
import { cn, numToInput, parseNum } from '@/lib/utils'
import type { Configuracion, Insumo, Receta } from '@/types/db'
import { FotoReceta } from './FotoReceta'
import { ProduccionModal } from './ProduccionModal'

const ESCALAS = [0.5, 1, 2, 3]

export function RecetaDetalle({
  receta,
  insumosPorId,
  config,
  onVolver,
  onEditar,
  onDuplicar,
  onEliminada,
}: {
  receta: Receta
  insumosPorId: Map<string, Insumo>
  config: Configuracion
  onVolver: () => void
  onEditar: () => void
  onDuplicar: () => void
  onEliminada: () => void
}) {
  const f = useFormat()
  const eliminar = useEliminarReceta()
  const actualizarPrecio = useActualizarPrecioReceta()
  const [lotesTxt, setLotesTxt] = useState('1')
  const [producir, setProducir] = useState(false)
  const [precioTxt, setPrecioTxt] = useState(receta.precio_venta != null ? numToInput(receta.precio_venta, 2) : '')

  const lotes = Math.max(parseNum(lotesTxt) ?? 1, 0.01)
  const base = costearReceta(receta, receta.receta_items, insumosPorId, config, 1)
  const escalado = costearReceta(receta, receta.receta_items, insumosPorId, config, lotes)
  const faltan = escalado.lineas.filter((ln) => ln.insumo && ln.insumo.stock_actual < ln.cantidad).length

  const borrar = () => {
    if (!confirm(`¿Eliminar la receta "${receta.nombre}"? Las producciones registradas se conservan.`)) return
    eliminar.mutate(receta, {
      onSuccess: () => {
        toast.success('Receta eliminada')
        onEliminada()
      },
    })
  }

  const guardarPrecio = (valor: number | null) => {
    actualizarPrecio.mutate(
      { id: receta.id, precio_venta: valor },
      {
        onSuccess: () => {
          setPrecioTxt(valor != null ? numToInput(valor, 2) : '')
          toast.success(valor != null ? 'Precio fijado' : 'Usando precio sugerido')
        },
      },
    )
  }

  const pasos = (receta.pasos ?? '')
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean)

  return (
    <div className="space-y-4">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-start 2xl:justify-between">
        <div className="min-w-0">
          <button onClick={onVolver} className="mb-2 flex cursor-pointer items-center gap-1 text-sm text-stone-500 hover:text-stone-900 lg:hidden">
            <ArrowLeft className="size-4" /> Recetas
          </button>
          <div className="flex items-start gap-4">
          <FotoReceta receta={receta} />
          <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-stone-900">{receta.nombre}</h2>
            <Badge tono="brand">{receta.categoria}</Badge>
          </div>
          {receta.descripcion && <p className="mt-1 text-sm text-stone-500">{receta.descripcion}</p>}
          <div className="mt-2 flex flex-wrap gap-4 text-sm text-stone-600">
            <span className="flex items-center gap-1.5">
              <ChefHat className="size-4 text-stone-400" /> Rinde {f.num(receta.rendimiento)} {receta.unidad_rendimiento}
            </span>
            {receta.tiempo_min > 0 && (
              <span className="flex items-center gap-1.5">
                <Clock className="size-4 text-stone-400" /> {receta.tiempo_min} min de trabajo
              </span>
            )}
          </div>
          </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setProducir(true)} disabled={!receta.receta_items.length}>
            <Flame /> Producir
          </Button>
          <Button variant="outline" onClick={onEditar}>
            <Pencil /> Editar
          </Button>
          <Button variant="ghost" size="icon" title="Duplicar" aria-label="Duplicar" onClick={onDuplicar}>
            <Copy />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title="Eliminar"
            aria-label="Eliminar"
            className="text-red-600 hover:bg-red-50"
            onClick={borrar}
          >
            <Trash2 />
          </Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* Ingredientes escalables */}
        <Card>
          <CardHeader
            title="Ingredientes"
            description={`Para ${f.num(escalado.unidades)} ${receta.unidad_rendimiento}`}
            action={
              <div className="flex items-center gap-1.5">
                {ESCALAS.map((x) => (
                  <button
                    key={x}
                    onClick={() => setLotesTxt(String(x))}
                    className={cn(
                      'cursor-pointer rounded-lg px-2 py-1 text-xs font-medium',
                      lotes === x ? 'bg-brand-700 text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200',
                    )}
                  >
                    ×{x === 0.5 ? '½' : x}
                  </button>
                ))}
                <NumberInput
                  value={lotesTxt}
                  onChange={(e) => setLotesTxt(e.target.value)}
                  className="h-8 w-14 px-2 text-center text-xs"
                  aria-label="Multiplicar receta"
                />
              </div>
            }
          />
          <CardBody>
            {receta.receta_items.length === 0 ? (
              <p className="text-sm text-stone-500">Esta receta aún no tiene ingredientes.</p>
            ) : (
              <>
                <ul className="divide-y divide-stone-100">
                  {escalado.lineas.map((ln, idx) => {
                    const alcanza = ln.insumo ? ln.insumo.stock_actual >= ln.cantidad : false
                    return (
                      <li key={`${ln.insumo_id}-${idx}`} className="flex items-center gap-3 py-2 text-sm">
                        {alcanza ? (
                          <CheckCircle2 className="size-4 shrink-0 text-emerald-500" aria-label="Hay stock suficiente" />
                        ) : (
                          <AlertTriangle className="size-4 shrink-0 text-amber-500" aria-label="Stock insuficiente" />
                        )}
                        <span className="min-w-0 flex-1 truncate text-stone-800">{ln.insumo?.nombre ?? 'Insumo eliminado'}</span>
                        <span className="font-medium text-stone-900 tabular-nums">
                          {ln.insumo ? f.cantidad(ln.cantidad, ln.insumo.unidad) : f.num(ln.cantidad)}
                        </span>
                        <span className="w-20 text-right text-stone-500 tabular-nums">{f.money(ln.costo)}</span>
                      </li>
                    )
                  })}
                </ul>
                <p className={cn('mt-3 text-xs', faltan ? 'text-amber-700' : 'text-emerald-700')}>
                  {faltan
                    ? `Te falta stock de ${faltan} ${faltan === 1 ? 'insumo' : 'insumos'} para esta cantidad.`
                    : 'Tienes stock suficiente para esta cantidad.'}
                </p>
              </>
            )}
          </CardBody>
        </Card>

        {/* Costos y precio */}
        <div className="space-y-4">
          <Card>
            <CardHeader title="Costo" description="Por lote (receta × 1)" />
            <CardBody>
              <dl className="space-y-2 text-sm">
                <Linea label="Ingredientes" valor={f.money(base.costoIngredientes)} />
                <Linea label="Empaque y materiales" valor={f.money(base.costoEmpaque)} />
                <Linea
                  label={`Mano de obra (${receta.tiempo_min} min × ${f.money(config.tarifa_hora)}/h)`}
                  valor={f.money(base.manoObra)}
                />
                <Linea label={`Gastos indirectos (${config.porcentaje_indirectos} %)`} valor={f.money(base.indirectos)} />
                <div className="border-t border-stone-100 pt-2">
                  <Linea label="Costo total" valor={f.money(base.costoTotal)} fuerte />
                  <Linea label={`Costo por ${receta.unidad_rendimiento.replace(/s$/, '')}`} valor={f.money(base.costoUnitario)} fuerte />
                </div>
              </dl>
              {config.tarifa_hora === 0 && (
                <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  No estás cobrando tu tiempo.{' '}
                  <Link to="/configuracion" className="font-medium underline">
                    Configura tu tarifa por hora
                  </Link>
                  .
                </p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Precio de venta"
              description={`Sugerido con ${f.num(base.margenObjetivo)} % ${config.modo_margen === 'markup' ? 'sobre el costo' : 'de margen'}: ${f.money(base.precioSugerido)}`}
            />
            <CardBody className="space-y-4">
              <div className="flex gap-2">
                <NumberInput
                  value={precioTxt}
                  placeholder={base.precioSugerido.toFixed(2)}
                  onChange={(e) => setPrecioTxt(e.target.value)}
                  aria-label="Precio de venta por unidad"
                />
                <Button
                  variant="secondary"
                  disabled={actualizarPrecio.isPending}
                  onClick={() => {
                    const v = parseNum(precioTxt)
                    guardarPrecio(v !== null && v >= 0 ? v : null)
                  }}
                >
                  Fijar
                </Button>
                {base.precioEsManual && (
                  <Button variant="ghost" disabled={actualizarPrecio.isPending} onClick={() => guardarPrecio(null)}>
                    Usar sugerido
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Mini
                  label="Precio por unidad"
                  valor={f.money(base.precioVenta)}
                  extra={base.precioEsManual ? <Badge tono="brand">Manual</Badge> : <Badge>Sugerido</Badge>}
                />
                <Mini label="Ganancia por unidad" valor={f.money(base.gananciaUnidad)} alerta={base.gananciaUnidad < 0} />
                <Mini label="Margen sobre el precio" valor={f.pct(base.margenReal)} alerta={base.margenReal < 0} />
                <Mini label="Ganancia sobre el costo" valor={f.pct(base.markupReal)} alerta={base.markupReal < 0} />
              </div>
              <p className="text-xs text-stone-500">
                Ganancia por lote: <strong className="text-stone-800">{f.money(base.gananciaTotal)}</strong>
                {lotes !== 1 && (
                  <>
                    {' '}
                    · con ×{f.num(lotes)}: <strong className="text-stone-800">{f.money(escalado.gananciaTotal)}</strong>
                  </>
                )}
              </p>
            </CardBody>
          </Card>
        </div>
      </div>

      {(pasos.length > 0 || receta.notas) && (
        <Card>
          <CardHeader title="Preparación" />
          <CardBody>
            {pasos.length > 0 && (
              <ol className="space-y-2.5">
                {pasos.map((p, i) => (
                  <li key={i} className="flex gap-3 text-sm text-stone-700">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800">
                      {i + 1}
                    </span>
                    <span className="pt-0.5">{p.replace(/^\d+[.)-]\s*/, '')}</span>
                  </li>
                ))}
              </ol>
            )}
            {receta.notas && (
              <p className="mt-4 rounded-xl bg-stone-50 px-4 py-3 text-sm whitespace-pre-wrap text-stone-600">{receta.notas}</p>
            )}
          </CardBody>
        </Card>
      )}

      {producir && (
        <ProduccionModal
          receta={receta}
          insumosPorId={insumosPorId}
          config={config}
          lotesIniciales={lotes}
          onClose={() => setProducir(false)}
        />
      )}
    </div>
  )
}

function Linea({ label, valor, fuerte }: { label: string; valor: string; fuerte?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={fuerte ? 'font-medium text-stone-900' : 'text-stone-500'}>{label}</dt>
      <dd className={cn('tabular-nums', fuerte ? 'font-semibold text-stone-900' : 'text-stone-700')}>{valor}</dd>
    </div>
  )
}

function Mini({ label, valor, alerta, extra }: { label: string; valor: string; alerta?: boolean; extra?: ReactNode }) {
  return (
    <div className="rounded-xl bg-stone-50 p-3">
      <p className="text-xs text-stone-500">{label}</p>
      <p className={cn('mt-0.5 flex items-center gap-2 font-semibold tabular-nums', alerta ? 'text-red-600' : 'text-stone-900')}>
        {valor} {extra}
      </p>
    </div>
  )
}
