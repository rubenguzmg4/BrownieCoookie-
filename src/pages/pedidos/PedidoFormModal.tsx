import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Plus, Trash2, UserCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { useClientes } from '@/api/clientes'
import { useCombosOpcional } from '@/api/combos'
import { useConfig } from '@/api/config'
import { useInsumos } from '@/api/insumos'
import { useGuardarPedido, type PedidoItemInput } from '@/api/pedidos'
import { useRecetas } from '@/api/recetas'
import { Button } from '@/components/ui/button'
import { Field, Input, NumberInput, Segmented, Select, Textarea } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { useFormat } from '@/hooks/useFormat'
import { costearCombo } from '@/lib/combos'
import { costearReceta } from '@/lib/costeo'
import { aInputsFecha, claveDia, desdeInputsFecha, METODOS_PAGO, sumarDias } from '@/lib/pedidos'
import { normalizar, numToInput, parseNum, round } from '@/lib/utils'
import type { MetodoPago, Modalidad, Pedido } from '@/types/db'

interface Fila {
  key: string
  receta_id: string // '' = producto libre
  combo_id: string
  descripcion: string
  cantidad: string
  precio: string
  costo: number | null
}

let contador = 0
const nuevaKey = () => `item-${++contador}`
const filaVacia = (): Fila => ({ key: nuevaKey(), receta_id: '', combo_id: '', descripcion: '', cantidad: '1', precio: '', costo: null })
const valorProducto = (x: Fila) => (x.combo_id ? `combo:${x.combo_id}` : x.receta_id)

export interface PedidoFormInicial {
  pedido?: Pedido | null
  /** Repetir: copia productos y cliente, pero crea un pedido nuevo. */
  repetir?: boolean
  clienteId?: string | null
  /** Abrir con un combo ya agregado (desde Combos y cajas). */
  comboId?: string | null
  fecha?: string // YYYY-MM-DD
}

export function PedidoFormModal({
  inicial,
  onClose,
  onGuardado,
}: {
  inicial: PedidoFormInicial
  onClose: () => void
  onGuardado: (id: string) => void
}) {
  const f = useFormat()
  const { config } = useConfig()
  const guardar = useGuardarPedido()
  const { data: clientes = [] } = useClientes()
  const { data: recetas = [] } = useRecetas()
  const { data: insumos = [] } = useInsumos()
  const combos = useCombosOpcional()

  const base = inicial.pedido ?? null
  const editando = Boolean(base && !inicial.repetir)
  const fechaBase = base && editando ? aInputsFecha(base.fecha_entrega) : null
  const clienteInicial = base?.cliente ?? clientes.find((c) => c.id === inicial.clienteId) ?? null

  const [clienteId, setClienteId] = useState<string | null>(clienteInicial?.id ?? inicial.clienteId ?? null)
  const [clienteNombre, setClienteNombre] = useState(clienteInicial?.nombre ?? '')
  const [clienteTel, setClienteTel] = useState(clienteInicial?.telefono ?? '')
  const [sugerencias, setSugerencias] = useState(false)
  const [fecha, setFecha] = useState(fechaBase?.fecha ?? inicial.fecha ?? claveDia(sumarDias(new Date(), 1)))
  const [horaTxt, setHoraTxt] = useState(fechaBase?.hora ?? (base ? aInputsFecha(base.fecha_entrega).hora : '12:00'))
  const [modalidad, setModalidad] = useState<Modalidad>(base?.modalidad ?? 'recoge')
  const [direccion, setDireccion] = useState(base?.direccion ?? '')
  const [filas, setFilas] = useState<Fila[]>(() =>
    base?.pedido_items.length
      ? base.pedido_items.map((it) => ({
          key: nuevaKey(),
          receta_id: it.receta_id ?? '',
          combo_id: it.combo_id ?? '',
          descripcion: it.descripcion,
          cantidad: numToInput(it.cantidad, 2),
          precio: numToInput(it.precio_unitario, 2),
          costo: it.costo_unitario,
        }))
      : [filaVacia()],
  )
  const [descuento, setDescuento] = useState(base && editando && base.descuento ? numToInput(base.descuento, 2) : '')
  const [envio, setEnvio] = useState(base?.costo_envio ? numToInput(base.costo_envio, 2) : '')
  const [propina, setPropina] = useState(base && editando && base.propina ? numToInput(base.propina, 2) : '')
  const [notas, setNotas] = useState(base?.notas ?? '')
  const [anticipo, setAnticipo] = useState('')
  const [metodo, setMetodo] = useState<MetodoPago>('efectivo')
  const [error, setError] = useState<string | null>(null)

  // Si el cliente llegó por id (desde su ficha) y la lista aún no había cargado, completar nombre/teléfono.
  useEffect(() => {
    if (!clienteId || clienteNombre) return
    const c = clientes.find((x) => x.id === clienteId)
    if (c) {
      setClienteNombre(c.nombre)
      setClienteTel(c.telefono ?? '')
    }
  }, [clientes, clienteId, clienteNombre])

  // Costeo de cada receta para sugerir precio y guardar el costo estimado.
  const costeos = useMemo(() => {
    const porId = new Map(insumos.map((i) => [i.id, i]))
    return new Map(recetas.map((r) => [r.id, costearReceta(r, r.receta_items, porId, config)]))
  }, [recetas, insumos, config])
  const costeosCombo = useMemo(() => {
    const porId = new Map(insumos.map((i) => [i.id, i]))
    const recetasPorId = new Map(recetas.map((r) => [r.id, r]))
    return new Map(combos.map((c) => [c.id, costearCombo(c, recetasPorId, costeos, porId, config)]))
  }, [combos, recetas, insumos, costeos, config])

  const datosCombo = (comboId: string): Partial<Fila> => {
    const cb = combos.find((x) => x.id === comboId)
    const c = costeosCombo.get(comboId)
    return {
      receta_id: '',
      combo_id: comboId,
      descripcion: cb?.nombre ?? '',
      precio: c ? numToInput(round(c.precioVenta, 2), 2) : '',
      costo: c ? round(c.costo, 4) : null,
    }
  }

  // Abierto desde "Usar en pedido" de un combo: agregarlo cuando los combos hayan cargado.
  const comboAplicado = useRef(false)
  useEffect(() => {
    if (comboAplicado.current || !inicial.comboId || !costeosCombo.has(inicial.comboId)) return
    comboAplicado.current = true
    setFilas([{ ...filaVacia(), ...datosCombo(inicial.comboId) }])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [costeosCombo, inicial.comboId])

  const coincidencias = useMemo(() => {
    const q = normalizar(clienteNombre.trim())
    if (!q || clienteId) return []
    return clientes
      .filter((c) => normalizar(`${c.nombre} ${c.telefono ?? ''}`).includes(q))
      .slice(0, 6)
  }, [clientes, clienteNombre, clienteId])

  const actualizar = (key: string, cambios: Partial<Fila>) =>
    setFilas((fs) => fs.map((x) => (x.key === key ? { ...x, ...cambios } : x)))

  const elegirReceta = (key: string, valor: string) => {
    if (!valor) return actualizar(key, { receta_id: '', combo_id: '', descripcion: '', precio: '', costo: null })
    if (valor.startsWith('combo:')) return actualizar(key, datosCombo(valor.slice(6)))
    const recetaId = valor
    const r = recetas.find((x) => x.id === recetaId)
    const c = costeos.get(recetaId)
    actualizar(key, {
      receta_id: recetaId,
      combo_id: '',
      descripcion: r?.nombre ?? '',
      precio: c ? numToInput(round(c.precioVenta, 2), 2) : '',
      costo: c ? round(c.costoUnitario, 4) : null,
    })
  }

  const items: PedidoItemInput[] = filas
    .map((x) => ({
      receta_id: x.receta_id || null,
      combo_id: x.combo_id || null,
      descripcion: x.descripcion.trim(),
      cantidad: parseNum(x.cantidad) ?? 0,
      precio_unitario: parseNum(x.precio) ?? 0,
      costo_unitario: x.costo,
    }))
    .filter((x) => x.descripcion && x.cantidad > 0)

  const subtotal = items.reduce((s, it) => s + it.cantidad * it.precio_unitario, 0)
  const total = Math.max(subtotal - (parseNum(descuento) ?? 0) + (parseNum(envio) ?? 0), 0)
  const costo = items.reduce((s, it) => s + it.cantidad * (it.costo_unitario ?? 0), 0)
  const montoAnticipo = parseNum(anticipo) ?? 0

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!clienteNombre.trim()) return setError('Escribe el nombre del cliente.')
    if (!fecha) return setError('Indica la fecha de entrega.')
    if (!items.length) return setError('Agrega al menos un producto con cantidad.')
    if (montoAnticipo < 0) return setError('El anticipo no puede ser negativo.')

    guardar.mutate(
      {
        id: editando ? base!.id : null,
        cliente_id: clienteId,
        cliente_nombre: clienteId ? null : clienteNombre.trim(),
        cliente_telefono: clienteTel.trim() || null,
        fecha_entrega: desdeInputsFecha(fecha, horaTxt),
        modalidad,
        direccion: modalidad === 'envio' ? direccion.trim() || null : null,
        descuento: Math.max(parseNum(descuento) ?? 0, 0),
        costo_envio: modalidad === 'envio' ? Math.max(parseNum(envio) ?? 0, 0) : 0,
        propina: Math.max(parseNum(propina) ?? 0, 0),
        notas: notas.trim() || null,
        items,
        anticipo:
          !editando && montoAnticipo > 0
            ? { monto: montoAnticipo, metodo, tipo: montoAnticipo >= total ? 'liquidacion' : 'anticipo' }
            : null,
      },
      {
        onSuccess: (id) => {
          toast.success(editando ? 'Pedido actualizado' : 'Pedido registrado')
          onGuardado(id)
        },
      },
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={editando ? `Editar pedido #${base!.numero}` : 'Nuevo pedido'}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="form-pedido" disabled={guardar.isPending}>
            {guardar.isPending ? 'Guardando…' : editando ? 'Guardar cambios' : 'Registrar pedido'}
          </Button>
        </>
      }
    >
      <form id="form-pedido" onSubmit={onSubmit} className="space-y-6">
        {/* Cliente */}
        <section className="grid gap-4 sm:grid-cols-2">
          <Field label="Cliente" htmlFor="p-cliente" hint={clienteId ? 'Cliente registrado' : clienteNombre ? 'Se creará como cliente nuevo' : undefined}>
            <div className="relative">
              <Input
                id="p-cliente"
                autoComplete="off"
                placeholder="Nombre del cliente"
                value={clienteNombre}
                onChange={(e) => {
                  setClienteNombre(e.target.value)
                  setClienteId(null)
                  setSugerencias(true)
                }}
                onFocus={() => setSugerencias(true)}
                onBlur={() => setTimeout(() => setSugerencias(false), 150)}
                className={clienteId ? 'pr-16' : undefined}
              />
              {clienteId && (
                <span className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
                  <UserCheck className="size-4 text-emerald-600" />
                  <button
                    type="button"
                    className="cursor-pointer rounded p-1 text-stone-400 hover:text-stone-700"
                    aria-label="Cambiar cliente"
                    onClick={() => {
                      setClienteId(null)
                      setClienteNombre('')
                      setClienteTel('')
                    }}
                  >
                    <X className="size-4" />
                  </button>
                </span>
              )}
              {sugerencias && coincidencias.length > 0 && (
                <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-stone-200 bg-white shadow-lg">
                  {coincidencias.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-brand-50"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setClienteId(c.id)
                          setClienteNombre(c.nombre)
                          setClienteTel(c.telefono ?? '')
                          setSugerencias(false)
                        }}
                      >
                        <span className="font-medium text-stone-800">{c.nombre}</span>
                        <span className="text-xs text-stone-500">{c.telefono}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Field>
          <Field label="Teléfono" htmlFor="p-tel">
            <Input id="p-tel" type="tel" inputMode="tel" placeholder="Para WhatsApp" value={clienteTel} onChange={(e) => setClienteTel(e.target.value)} />
          </Field>
        </section>

        {/* Entrega */}
        <section className="grid gap-4 sm:grid-cols-3">
          <Field label="Fecha de entrega" htmlFor="p-fecha">
            <Input id="p-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </Field>
          <Field label="Hora" htmlFor="p-hora">
            <Input id="p-hora" type="time" value={horaTxt} onChange={(e) => setHoraTxt(e.target.value)} />
          </Field>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-stone-700">Entrega</span>
            <Segmented
              value={modalidad}
              onChange={setModalidad}
              options={[
                { value: 'recoge', label: 'Recoge' },
                { value: 'envio', label: 'Envío' },
              ]}
            />
          </div>
          {modalidad === 'envio' && (
            <>
              <Field label="Dirección" htmlFor="p-dir" className="sm:col-span-2">
                <Input id="p-dir" placeholder="Calle, número, referencias" value={direccion} onChange={(e) => setDireccion(e.target.value)} />
              </Field>
              <Field label="Costo de envío" htmlFor="p-envio">
                <NumberInput id="p-envio" placeholder="0.00" value={envio} onChange={(e) => setEnvio(e.target.value)} />
              </Field>
            </>
          )}
        </section>

        {/* Productos */}
        <section>
          <h3 className="mb-2 font-semibold text-stone-900">Productos</h3>
          <div className="space-y-2">
            {filas.map((x) => {
              const cant = parseNum(x.cantidad) ?? 0
              const precio = parseNum(x.precio) ?? 0
              return (
                <div key={x.key} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto_auto] items-center gap-2 rounded-xl bg-stone-50 p-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_5rem_7rem_6rem_auto]">
                  <Select
                    value={valorProducto(x)}
                    onChange={(e) => elegirReceta(x.key, e.target.value)}
                    aria-label="Producto"
                    className="col-span-4 sm:col-span-1"
                  >
                    <option value="">Otro producto (escribir)…</option>
                    <optgroup label="Recetas">
                      {recetas
                        .filter((r) => r.activo || r.id === x.receta_id)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.nombre}
                          </option>
                        ))}
                    </optgroup>
                    {combos.some((c) => c.activo || c.id === x.combo_id) && (
                      <optgroup label="Combos y cajas">
                        {combos
                          .filter((c) => c.activo || c.id === x.combo_id)
                          .map((c) => (
                            <option key={c.id} value={`combo:${c.id}`}>
                              {c.nombre}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  </Select>
                  <Input
                    placeholder="Descripción"
                    value={x.descripcion}
                    onChange={(e) => actualizar(x.key, { descripcion: e.target.value })}
                    className="col-span-4 sm:col-span-1"
                    aria-label="Descripción"
                  />
                  <NumberInput
                    value={x.cantidad}
                    onChange={(e) => actualizar(x.key, { cantidad: e.target.value })}
                    aria-label="Cantidad"
                    placeholder="Cant."
                  />
                  <NumberInput
                    value={x.precio}
                    onChange={(e) => actualizar(x.key, { precio: e.target.value })}
                    aria-label="Precio unitario"
                    placeholder="Precio c/u"
                  />
                  <span className="text-right text-sm font-medium text-stone-700 tabular-nums">{f.money(cant * precio)}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Quitar producto"
                    onClick={() => setFilas((fs) => (fs.length > 1 ? fs.filter((y) => y.key !== x.key) : [filaVacia()]))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              )
            })}
            <Button variant="secondary" size="sm" onClick={() => setFilas((fs) => [...fs, filaVacia()])}>
              <Plus /> Agregar producto
            </Button>
          </div>
        </section>

        {/* Totales y pago */}
        <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Descuento" htmlFor="p-desc">
              <NumberInput id="p-desc" placeholder="0.00" value={descuento} onChange={(e) => setDescuento(e.target.value)} />
            </Field>
            <Field label="Propina (opcional)" htmlFor="p-propina" hint="No se suma al total a cobrar.">
              <NumberInput id="p-propina" placeholder="0.00" value={propina} onChange={(e) => setPropina(e.target.value)} />
            </Field>
            {!editando && (
              <>
                <Field label="Anticipo recibido" htmlFor="p-anticipo" hint="Opcional. Después puedes registrar más pagos.">
                  <NumberInput id="p-anticipo" placeholder="0.00" value={anticipo} onChange={(e) => setAnticipo(e.target.value)} />
                </Field>
                <Field label="Método" htmlFor="p-metodo">
                  <Select id="p-metodo" value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPago)}>
                    {METODOS_PAGO.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </>
            )}
            <Field label="Notas" htmlFor="p-notas" className="sm:col-span-2">
              <Textarea
                id="p-notas"
                rows={2}
                placeholder="Dedicatoria, sabores, alergias, decoración…"
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
              />
            </Field>
          </div>
          <dl className="space-y-2 rounded-2xl border border-brand-200 bg-brand-50/60 p-4 text-sm">
            <Linea label="Subtotal" valor={f.money(subtotal)} />
            {(parseNum(descuento) ?? 0) > 0 && <Linea label="Descuento" valor={`−${f.money(parseNum(descuento) ?? 0)}`} />}
            {modalidad === 'envio' && (parseNum(envio) ?? 0) > 0 && <Linea label="Envío" valor={f.money(parseNum(envio) ?? 0)} />}
            <div className="border-t border-brand-200 pt-2">
              <Linea label="Total" valor={f.money(total)} fuerte />
            </div>
            {!editando && montoAnticipo > 0 && (
              <>
                <Linea label="Anticipo" valor={`−${f.money(montoAnticipo)}`} />
                <Linea label="Saldo" valor={f.money(Math.max(total - montoAnticipo, 0))} fuerte />
              </>
            )}
            {costo > 0 && (
              <p className="pt-1 text-xs text-stone-500">
                Costo estimado {f.money(costo)} · ganancia ≈ <strong>{f.money(total - costo - (modalidad === 'envio' ? parseNum(envio) ?? 0 : 0))}</strong>
              </p>
            )}
          </dl>
        </section>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </form>
    </Modal>
  )
}

function Linea({ label, valor, fuerte }: { label: string; valor: string; fuerte?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={fuerte ? 'font-medium text-stone-900' : 'text-stone-600'}>{label}</dt>
      <dd className={fuerte ? 'font-semibold text-stone-900 tabular-nums' : 'text-stone-700 tabular-nums'}>{valor}</dd>
    </div>
  )
}
