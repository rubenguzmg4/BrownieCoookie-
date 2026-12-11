import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { useRegistrarMovimiento } from '@/api/insumos'
import { Button } from '@/components/ui/button'
import { Checkbox, Field, Input, NumberInput, QtyInput, Segmented } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { useFormat } from '@/hooks/useFormat'
import { aBase, UNIDADES_ENTRADA } from '@/lib/unidades'
import { parseNum } from '@/lib/utils'
import type { Insumo } from '@/types/db'

export type TipoManual = 'compra' | 'consumo' | 'merma' | 'ajuste'

const OPCIONES: { value: TipoManual; label: string }[] = [
  { value: 'compra', label: 'Compra' },
  { value: 'consumo', label: 'Uso' },
  { value: 'merma', label: 'Merma' },
  { value: 'ajuste', label: 'Conteo' },
]

const AYUDA: Record<TipoManual, string> = {
  compra: 'Suma al stock lo que compraste.',
  consumo: 'Resta lo que usaste fuera de una receta registrada.',
  merma: 'Resta lo que se echó a perder, se cayó o caducó.',
  ajuste: 'Escribe cuánto tienes realmente y se corrige la diferencia.',
}

export function MovimientoModal({
  insumo,
  tipoInicial,
  onClose,
}: {
  insumo: Insumo
  tipoInicial: TipoManual
  onClose: () => void
}) {
  const f = useFormat()
  const registrar = useRegistrarMovimiento()
  const unidades = UNIDADES_ENTRADA[insumo.unidad].map((u) => u.value)
  const [tipo, setTipo] = useState<TipoManual>(tipoInicial)
  const [cantidad, setCantidad] = useState('')
  const [unidad, setUnidad] = useState<string>(insumo.unidad === 'g' ? 'kg' : insumo.unidad === 'ml' ? 'l' : 'pza')
  const [costo, setCosto] = useState('')
  const [actualizarCosto, setActualizarCosto] = useState(true)
  const [nota, setNota] = useState('')
  const [caduca, setCaduca] = useState('')
  const [error, setError] = useState<string | null>(null)

  const base = aBase(parseNum(cantidad) ?? 0, insumo.unidad, unidad)
  const costoEstimado = base * insumo.costo_unitario
  const delta = tipo === 'ajuste' ? base - insumo.stock_actual : tipo === 'compra' ? base : -base
  const stockFinal = insumo.stock_actual + delta

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (tipo !== 'ajuste' && base <= 0) return setError('Escribe una cantidad mayor a cero.')
    if (tipo === 'ajuste' && base < 0) return setError('El conteo no puede ser negativo.')
    if (delta === 0) return setError('No hay cambio en el stock.')
    const costoTotal = tipo === 'compra' ? parseNum(costo) : null
    if (costoTotal !== null && costoTotal < 0) return setError('El costo no puede ser negativo.')

    registrar.mutate(
      {
        insumo_id: insumo.id,
        tipo,
        cantidad: delta,
        costo_total: costoTotal,
        nota: nota.trim() || null,
        ...(tipo === 'compra' && caduca ? { caduca } : {}),
        actualizarCosto:
          tipo === 'compra' && actualizarCosto && costoTotal !== null && costoTotal > 0
            ? { presentacion_cantidad: base, presentacion_precio: costoTotal }
            : undefined,
      },
      {
        onSuccess: () => {
          toast.success(`${insumo.nombre}: stock ahora ${f.cantidad(stockFinal, insumo.unidad)}`)
          onClose()
        },
      },
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={insumo.nombre}
      description={`Stock actual: ${f.cantidad(insumo.stock_actual, insumo.unidad)}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="form-movimiento" disabled={registrar.isPending}>
            {registrar.isPending ? 'Guardando…' : 'Registrar'}
          </Button>
        </>
      }
    >
      <form id="form-movimiento" onSubmit={onSubmit} className="space-y-4">
        <Segmented value={tipo} onChange={setTipo} options={OPCIONES} className="w-full" />
        <p className="text-sm text-stone-500">{AYUDA[tipo]}</p>

        <Field label={tipo === 'ajuste' ? 'Cantidad real que tienes' : 'Cantidad'} htmlFor="mov-cant">
          <QtyInput
            id="mov-cant"
            value={cantidad}
            onValueChange={setCantidad}
            unidad={unidad}
            onUnidadChange={setUnidad}
            unidades={unidades}
          />
        </Field>

        {tipo === 'compra' && (
          <>
            <Field
              label="¿Cuánto pagaste en total?"
              htmlFor="mov-costo"
              hint={base > 0 ? `Al costo actual serían ${f.money(costoEstimado)}` : 'Opcional, pero ayuda a tus finanzas.'}
            >
              <NumberInput id="mov-costo" placeholder="0.00" value={costo} onChange={(e) => setCosto(e.target.value)} />
            </Field>
            <Field label="Caduca el" htmlFor="mov-caduca" hint="Opcional. Te avisaré antes de que caduque.">
              <Input id="mov-caduca" type="date" value={caduca} onChange={(e) => setCaduca(e.target.value)} />
            </Field>
            <Checkbox
              checked={actualizarCosto}
              onChange={setActualizarCosto}
              label="Actualizar el costo del insumo con esta compra"
              hint="Así tus recetas se calculan con el precio más reciente."
            />
          </>
        )}

        <Field label="Nota" htmlFor="mov-nota">
          <Input id="mov-nota" placeholder="Opcional" value={nota} onChange={(e) => setNota(e.target.value)} />
        </Field>

        {(base > 0 || tipo === 'ajuste') && cantidad !== '' && (
          <div className="rounded-xl bg-stone-50 px-4 py-3 text-sm">
            <span className="text-stone-500">Quedará en </span>
            <span className={stockFinal < 0 ? 'font-semibold text-red-600' : 'font-semibold text-stone-900'}>
              {f.cantidad(stockFinal, insumo.unidad)}
            </span>
            {stockFinal < 0 && <span className="text-red-600"> (negativo: revisa la cantidad)</span>}
          </div>
        )}
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </form>
    </Modal>
  )
}
