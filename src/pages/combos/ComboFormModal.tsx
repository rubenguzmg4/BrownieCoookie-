import { useMemo, useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useEliminarCombo, useGuardarCombo } from '@/api/combos'
import { Button } from '@/components/ui/button'
import { Checkbox, Field, Input, NumberInput, Select } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { useFormat } from '@/hooks/useFormat'
import { esIngrediente } from '@/lib/catalogos'
import { costearCombo } from '@/lib/combos'
import type { Costeo } from '@/lib/costeo'
import { numToInput, parseNum, round } from '@/lib/utils'
import type { Combo, Configuracion, Insumo, Receta } from '@/types/db'

interface Linea {
  key: string
  valor: string // 'r:<id>' receta · 'i:<id>' insumo · '' sin elegir
  cantidad: string
}

let n = 0
const nueva = (valor = '', cantidad = '1'): Linea => ({ key: `l${++n}`, valor, cantidad })

export function ComboFormModal({
  combo,
  recetas,
  insumos,
  costeos,
  config,
  onClose,
}: {
  combo: Combo | null
  recetas: Receta[]
  insumos: Insumo[]
  costeos: Map<string, Costeo>
  config: Configuracion
  onClose: () => void
}) {
  const f = useFormat()
  const guardar = useGuardarCombo()
  const eliminar = useEliminarCombo()
  const [nombre, setNombre] = useState(combo?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(combo?.descripcion ?? '')
  const [precio, setPrecio] = useState(combo?.precio_venta != null ? numToInput(combo.precio_venta, 2) : '')
  const [activo, setActivo] = useState(combo?.activo ?? true)
  const [lineas, setLineas] = useState<Linea[]>(() =>
    combo?.combo_items.length
      ? combo.combo_items.map((it) => nueva(it.receta_id ? `r:${it.receta_id}` : `i:${it.insumo_id}`, numToInput(it.cantidad, 3)))
      : [nueva(), nueva()],
  )
  const [error, setError] = useState<string | null>(null)

  const recetasPorId = useMemo(() => new Map(recetas.map((r) => [r.id, r])), [recetas])
  const insumosPorId = useMemo(() => new Map(insumos.map((i) => [i.id, i])), [insumos])
  // Empaques y materiales primero: es lo que suele llevar una caja.
  const empaques = insumos.filter((i) => i.activo && !esIngrediente(i.categoria))
  const otrosInsumos = insumos.filter((i) => i.activo && esIngrediente(i.categoria))

  const items = lineas
    .map((l) => ({
      receta_id: l.valor.startsWith('r:') ? l.valor.slice(2) : null,
      insumo_id: l.valor.startsWith('i:') ? l.valor.slice(2) : null,
      cantidad: parseNum(l.cantidad) ?? 0,
    }))
    .filter((x) => (x.receta_id || x.insumo_id) && x.cantidad > 0)

  const precioManual = precio.trim() === '' ? null : parseNum(precio)
  const c = costearCombo({ precio_venta: precioManual, combo_items: items }, recetasPorId, costeos, insumosPorId, config)

  const actualizar = (key: string, cambios: Partial<Linea>) => setLineas((ls) => ls.map((l) => (l.key === key ? { ...l, ...cambios } : l)))

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!nombre.trim()) return setError('Ponle un nombre al combo.')
    if (!items.some((x) => x.receta_id)) return setError('Agrega al menos un producto (receta).')
    if (precioManual !== null && precioManual < 0) return setError('El precio no puede ser negativo.')
    guardar.mutate(
      { id: combo?.id ?? null, nombre: nombre.trim(), descripcion: descripcion.trim() || null, precio_venta: precioManual, activo, items },
      {
        onSuccess: () => {
          toast.success(combo ? 'Combo actualizado' : 'Combo creado')
          onClose()
        },
      },
    )
  }

  const borrar = () => {
    if (!combo || !confirm(`¿Eliminar "${combo.nombre}"? Los pedidos que ya lo tienen no cambian.`)) return
    eliminar.mutate(combo.id, {
      onSuccess: () => {
        toast.success('Combo eliminado')
        onClose()
      },
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={combo ? 'Editar combo' : 'Nuevo combo o caja'}
      description="Junta productos de tus recetas con su empaque y ponle un precio de paquete."
      footer={
        <>
          {combo && (
            <Button variant="ghost" className="mr-auto text-red-600 hover:bg-red-50 hover:text-red-700" onClick={borrar} disabled={eliminar.isPending}>
              Eliminar
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="form-combo" disabled={guardar.isPending}>
            {guardar.isPending ? 'Guardando…' : 'Guardar'}
          </Button>
        </>
      }
    >
      <form id="form-combo" onSubmit={onSubmit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" htmlFor="cb-nombre">
            <Input id="cb-nombre" autoFocus placeholder="Ej. Caja 12 surtida" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </Field>
          <Field label="Descripción" htmlFor="cb-desc">
            <Input id="cb-desc" placeholder="Opcional (aparece en tu catálogo)" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
          </Field>
        </div>

        <section>
          <h3 className="mb-2 text-sm font-semibold text-stone-900">Contenido</h3>
          <div className="space-y-2">
            {lineas.map((l, idx) => {
              const linea = c.lineas.find((x) => (x.item.receta_id ? `r:${x.item.receta_id}` : `i:${x.item.insumo_id}`) === l.valor)
              return (
                <div key={l.key} className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] items-center gap-2 rounded-xl bg-stone-50 p-2 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_auto]">
                  <Select value={l.valor} onChange={(e) => actualizar(l.key, { valor: e.target.value })} aria-label={`Elemento ${idx + 1}`}>
                    <option value="">Elegir…</option>
                    <optgroup label="Productos (recetas)">
                      {recetas
                        .filter((r) => r.activo || l.valor === `r:${r.id}`)
                        .map((r) => (
                          <option key={r.id} value={`r:${r.id}`}>
                            {r.nombre} ({r.unidad_rendimiento})
                          </option>
                        ))}
                    </optgroup>
                    {empaques.length > 0 && (
                      <optgroup label="Empaques y materiales">
                        {empaques.map((i) => (
                          <option key={i.id} value={`i:${i.id}`}>
                            {i.nombre} ({i.unidad})
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {otrosInsumos.length > 0 && (
                      <optgroup label="Otros insumos">
                        {otrosInsumos.map((i) => (
                          <option key={i.id} value={`i:${i.id}`}>
                            {i.nombre} ({i.unidad})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </Select>
                  <NumberInput value={l.cantidad} onChange={(e) => actualizar(l.key, { cantidad: e.target.value })} aria-label="Cantidad" placeholder="Cant." />
                  <span className="hidden text-right text-sm text-stone-600 tabular-nums sm:block">{linea ? f.money(linea.costo) : '—'}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Quitar"
                    onClick={() => setLineas((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : [nueva()]))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              )
            })}
            <Button variant="secondary" size="sm" onClick={() => setLineas((ls) => [...ls, nueva()])}>
              <Plus /> Agregar
            </Button>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="space-y-3">
            <Field
              label="Precio del combo"
              htmlFor="cb-precio"
              hint={`Vacío = sugerido (${f.money(c.precioSugerido)}, ${config.modo_margen === 'markup' ? 'costo +' : 'margen'} ${f.pct(config.margen_objetivo)})`}
            >
              <NumberInput id="cb-precio" placeholder={numToInput(round(c.precioSugerido, 2), 2)} value={precio} onChange={(e) => setPrecio(e.target.value)} />
            </Field>
            <Checkbox checked={activo} onChange={setActivo} label="Disponible" hint="Los combos inactivos no aparecen al crear pedidos." />
          </div>
          <dl className="space-y-1.5 rounded-2xl border border-brand-200 bg-brand-50/60 p-4 text-sm">
            <Fila label="Costo total" valor={f.money(c.costo)} />
            <Fila label="Precio" valor={f.money(c.precioVenta)} fuerte />
            <Fila label="Ganancia" valor={`${f.money(c.ganancia)} · ${f.pct(c.margen)}`} />
            {c.precioSeparado > 0 && (
              <div className="border-t border-brand-200 pt-1.5">
                <Fila label="Por separado" valor={f.money(c.precioSeparado)} />
                {c.ahorro > 0 && <p className="text-xs text-stone-500">El cliente ahorra {f.money(c.ahorro)} comprando el combo.</p>}
              </div>
            )}
          </dl>
        </section>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </form>
    </Modal>
  )
}

function Fila({ label, valor, fuerte }: { label: string; valor: string; fuerte?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={fuerte ? 'font-medium text-stone-900' : 'text-stone-600'}>{label}</dt>
      <dd className={fuerte ? 'font-semibold text-stone-900 tabular-nums' : 'text-stone-700 tabular-nums'}>{valor}</dd>
    </div>
  )
}
