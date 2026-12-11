import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useGuardarReceta } from '@/api/recetas'
import { Button } from '@/components/ui/button'
import { Field, Input, NumberInput, Select, Textarea } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { useFormat } from '@/hooks/useFormat'
import { CATEGORIAS_INSUMO, CATEGORIAS_RECETA_SUGERIDAS, UNIDADES_RENDIMIENTO } from '@/lib/catalogos'
import { costearReceta } from '@/lib/costeo'
import { aBase, UNIDADES_ENTRADA } from '@/lib/unidades'
import { numToInput, parseNum } from '@/lib/utils'
import type { Configuracion, Insumo, Receta } from '@/types/db'

interface FilaItem {
  key: string
  insumo_id: string
  cantidad: string
  unidad: string
}

let contador = 0
const nuevaKey = () => `fila-${++contador}`

export function RecetaFormModal({
  receta,
  duplicar = false,
  insumos,
  config,
  categoriasExistentes,
  onClose,
  onGuardado,
}: {
  receta: Receta | null
  duplicar?: boolean
  insumos: Insumo[]
  config: Configuracion
  categoriasExistentes: string[]
  onClose: () => void
  onGuardado: (id: string) => void
}) {
  const f = useFormat()
  const guardar = useGuardarReceta()
  const insumosPorId = useMemo(() => new Map(insumos.map((i) => [i.id, i])), [insumos])

  const [nombre, setNombre] = useState(receta ? (duplicar ? `${receta.nombre} (copia)` : receta.nombre) : '')
  const [categoria, setCategoria] = useState(receta?.categoria ?? '')
  const [descripcion, setDescripcion] = useState(receta?.descripcion ?? '')
  const [rendimiento, setRendimiento] = useState(receta ? numToInput(receta.rendimiento, 2) : '')
  const [unidadRend, setUnidadRend] = useState(receta?.unidad_rendimiento ?? 'piezas')
  const [tiempo, setTiempo] = useState(receta ? String(receta.tiempo_min) : '')
  const [pasos, setPasos] = useState(receta?.pasos ?? '')
  const [notas, setNotas] = useState(receta?.notas ?? '')
  const [precioVenta, setPrecioVenta] = useState(receta?.precio_venta != null ? numToInput(receta.precio_venta, 2) : '')
  const [margen, setMargen] = useState(receta?.margen_objetivo != null ? numToInput(receta.margen_objetivo, 2) : '')
  const [filas, setFilas] = useState<FilaItem[]>(() =>
    receta?.receta_items.length
      ? receta.receta_items.map((it) => ({
          key: nuevaKey(),
          insumo_id: it.insumo_id,
          cantidad: numToInput(it.cantidad),
          unidad: insumosPorId.get(it.insumo_id)?.unidad ?? 'g',
        }))
      : [{ key: nuevaKey(), insumo_id: '', cantidad: '', unidad: 'g' }],
  )
  const [error, setError] = useState<string | null>(null)

  const categorias = useMemo(
    () => Array.from(new Set([...CATEGORIAS_RECETA_SUGERIDAS, ...categoriasExistentes])).sort(),
    [categoriasExistentes],
  )

  const actualizarFila = (key: string, cambios: Partial<FilaItem>) =>
    setFilas((fs) => fs.map((fl) => (fl.key === key ? { ...fl, ...cambios } : fl)))

  const elegirInsumo = (key: string, insumoId: string) => {
    const ins = insumosPorId.get(insumoId)
    actualizarFila(key, { insumo_id: insumoId, unidad: ins?.unidad ?? 'g' })
  }

  const itemsBase = filas
    .map((fl) => {
      const ins = insumosPorId.get(fl.insumo_id)
      const cant = parseNum(fl.cantidad) ?? 0
      return ins && cant > 0 ? { insumo_id: ins.id, cantidad: aBase(cant, ins.unidad, fl.unidad) } : null
    })
    .filter((x): x is { insumo_id: string; cantidad: number } => x !== null)

  const costeo = costearReceta(
    {
      rendimiento: parseNum(rendimiento) ?? 1,
      tiempo_min: parseNum(tiempo) ?? 0,
      precio_venta: parseNum(precioVenta),
      margen_objetivo: parseNum(margen),
    },
    itemsBase,
    insumosPorId,
    config,
  )

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const rend = parseNum(rendimiento)
    if (!nombre.trim()) return setError('Escribe el nombre de la receta.')
    if (!rend || rend <= 0) return setError('Indica cuántas piezas/porciones rinde.')
    const incompletas = filas.filter((fl) => (fl.insumo_id || fl.cantidad) && !(fl.insumo_id && (parseNum(fl.cantidad) ?? 0) > 0))
    if (incompletas.length) return setError('Revisa los ingredientes: cada uno necesita insumo y cantidad mayor a cero.')

    guardar.mutate(
      {
        id: duplicar ? null : (receta?.id ?? null),
        nombre: nombre.trim(),
        categoria: categoria.trim() || 'General',
        descripcion: descripcion.trim() || null,
        rendimiento: rend,
        unidad_rendimiento: unidadRend.trim() || 'piezas',
        tiempo_min: Math.round(parseNum(tiempo) ?? 0),
        pasos: pasos.trim() || null,
        notas: notas.trim() || null,
        precio_venta: parseNum(precioVenta),
        margen_objetivo: parseNum(margen),
        items: itemsBase,
      },
      {
        onSuccess: (id) => {
          toast.success(receta && !duplicar ? 'Receta actualizada' : 'Receta guardada')
          onGuardado(id)
        },
      },
    )
  }

  const activos = insumos.filter((i) => i.activo || filas.some((fl) => fl.insumo_id === i.id))

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={receta && !duplicar ? 'Editar receta' : 'Nueva receta'}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="form-receta" disabled={guardar.isPending}>
            {guardar.isPending ? 'Guardando…' : 'Guardar receta'}
          </Button>
        </>
      }
    >
      <form id="form-receta" onSubmit={onSubmit} className="space-y-6">
        <section className="grid gap-4 sm:grid-cols-6">
          <Field label="Nombre" htmlFor="r-nombre" className="sm:col-span-4">
            <Input
              id="r-nombre"
              autoFocus
              placeholder="Ej. Galletas chocochip clásicas"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
            />
          </Field>
          <Field label="Categoría" htmlFor="r-cat" className="sm:col-span-2">
            <Input id="r-cat" list="categorias-receta" placeholder="Galletas" value={categoria} onChange={(e) => setCategoria(e.target.value)} />
            <datalist id="categorias-receta">
              {categorias.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Rinde" htmlFor="r-rend" className="sm:col-span-2">
            <div className="flex gap-2">
              <NumberInput id="r-rend" placeholder="24" value={rendimiento} onChange={(e) => setRendimiento(e.target.value)} />
              <Input
                list="unidades-rend"
                aria-label="Unidad de rendimiento"
                value={unidadRend}
                onChange={(e) => setUnidadRend(e.target.value)}
              />
              <datalist id="unidades-rend">
                {UNIDADES_RENDIMIENTO.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>
          </Field>
          <Field label="Tiempo de trabajo (min)" htmlFor="r-tiempo" hint="Tu tiempo activo: mano de obra" className="sm:col-span-2">
            <NumberInput id="r-tiempo" inputMode="numeric" placeholder="60" value={tiempo} onChange={(e) => setTiempo(e.target.value)} />
          </Field>
          <Field label="Descripción corta" htmlFor="r-desc" className="sm:col-span-2">
            <Input id="r-desc" placeholder="Opcional" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
          </Field>
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-semibold text-stone-900">Ingredientes y empaques</h3>
            <span className="text-sm text-stone-500">
              Insumos: <strong className="text-stone-800 tabular-nums">{f.money(costeo.costoInsumos)}</strong>
            </span>
          </div>
          {insumos.length === 0 ? (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Primero registra tus insumos en{' '}
              <Link to="/insumos" className="font-medium underline" onClick={onClose}>
                Insumos y stock
              </Link>{' '}
              para poder usarlos en tus recetas.
            </p>
          ) : (
            <div className="space-y-2">
              {filas.map((fl) => {
                const ins = insumosPorId.get(fl.insumo_id)
                const cant = parseNum(fl.cantidad) ?? 0
                const costo = ins ? aBase(cant, ins.unidad, fl.unidad) * ins.costo_unitario : 0
                return (
                  <div
                    key={fl.key}
                    className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded-xl bg-stone-50 p-2 sm:grid-cols-[minmax(0,1fr)_9rem_6rem_auto]"
                  >
                    <Select
                      value={fl.insumo_id}
                      onChange={(e) => elegirInsumo(fl.key, e.target.value)}
                      aria-label="Insumo"
                      className="col-span-3 sm:col-span-1"
                    >
                      <option value="">Elige un insumo…</option>
                      {CATEGORIAS_INSUMO.map((c) => {
                        const opciones = activos.filter((i) => i.categoria === c.value)
                        if (!opciones.length) return null
                        return (
                          <optgroup key={c.value} label={c.plural}>
                            {opciones.map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.nombre}
                              </option>
                            ))}
                          </optgroup>
                        )
                      })}
                    </Select>
                    <div className="flex">
                      <NumberInput
                        placeholder="Cantidad"
                        value={fl.cantidad}
                        onChange={(e) => actualizarFila(fl.key, { cantidad: e.target.value })}
                        className="rounded-r-none"
                        aria-label="Cantidad"
                      />
                      <select
                        value={fl.unidad}
                        onChange={(e) => actualizarFila(fl.key, { unidad: e.target.value })}
                        className="h-10 rounded-r-lg border border-l-0 border-stone-300 bg-white px-1.5 text-sm"
                        aria-label="Unidad"
                        disabled={!ins}
                      >
                        {(ins ? UNIDADES_ENTRADA[ins.unidad] : UNIDADES_ENTRADA.g).map((u) => (
                          <option key={u.value} value={u.value}>
                            {u.value}
                          </option>
                        ))}
                      </select>
                    </div>
                    <span className="text-right text-sm text-stone-600 tabular-nums">{f.money(costo)}</span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Quitar"
                      onClick={() => setFilas((fs) => (fs.length > 1 ? fs.filter((x) => x.key !== fl.key) : fs))}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                )
              })}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setFilas((fs) => [...fs, { key: nuevaKey(), insumo_id: '', cantidad: '', unidad: 'g' }])}
              >
                <Plus /> Agregar insumo
              </Button>
            </div>
          )}
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <Field label="Preparación" htmlFor="r-pasos" hint="Un paso por línea." className="sm:col-span-2">
            <Textarea
              id="r-pasos"
              rows={6}
              placeholder={'1. Acremar mantequilla con azúcar\n2. Agregar huevo y vainilla\n3. Hornear 12 min a 180 °C'}
              value={pasos}
              onChange={(e) => setPasos(e.target.value)}
            />
          </Field>
          <Field label="Notas / tips" htmlFor="r-notas" className="sm:col-span-2">
            <Textarea id="r-notas" rows={2} placeholder="Temperatura, reposo, variaciones…" value={notas} onChange={(e) => setNotas(e.target.value)} />
          </Field>
        </section>

        <section className="rounded-2xl border border-brand-200 bg-brand-50/60 p-4">
          <h3 className="mb-3 font-semibold text-stone-900">Precio</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={`Ganancia objetivo (%) · ${config.modo_margen === 'markup' ? 'sobre el costo' : 'sobre el precio'}`}
              htmlFor="r-margen"
              hint={`Vacío = usar el general (${config.margen_objetivo} %)`}
            >
              <NumberInput id="r-margen" placeholder={String(config.margen_objetivo)} value={margen} onChange={(e) => setMargen(e.target.value)} />
            </Field>
            <Field
              label="Precio de venta por unidad (manual)"
              htmlFor="r-precio"
              hint={`Vacío = usar el sugerido (${f.money(costeo.precioSugerido)})`}
            >
              <NumberInput id="r-precio" placeholder={costeo.precioSugerido.toFixed(2)} value={precioVenta} onChange={(e) => setPrecioVenta(e.target.value)} />
            </Field>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <Resumen label="Costo total del lote" valor={f.money(costeo.costoTotal)} />
            <Resumen label="Costo por unidad" valor={f.money(costeo.costoUnitario)} />
            <Resumen label="Precio por unidad" valor={f.money(costeo.precioVenta)} />
            <Resumen
              label="Ganancia por unidad"
              valor={f.money(costeo.gananciaUnidad)}
              alerta={costeo.gananciaUnidad < 0}
            />
          </dl>
        </section>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </form>
    </Modal>
  )
}

function Resumen({ label, valor, alerta }: { label: string; valor: string; alerta?: boolean }) {
  return (
    <div className="rounded-xl bg-white p-3">
      <dt className="text-xs text-stone-500">{label}</dt>
      <dd className={alerta ? 'font-semibold text-red-600 tabular-nums' : 'font-semibold text-stone-900 tabular-nums'}>{valor}</dd>
    </div>
  )
}
