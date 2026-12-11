import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { useEliminarGasto, useGuardarGasto } from '@/api/finanzas'
import { Button } from '@/components/ui/button'
import { Checkbox, Field, Input, NumberInput, Select } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { useFormat } from '@/hooks/useFormat'
import { CATEGORIAS_GASTO } from '@/lib/finanzas'
import { claveDia, METODOS_PAGO } from '@/lib/pedidos'
import { numToInput, parseNum } from '@/lib/utils'
import type { CategoriaGasto, Gasto, MetodoPago } from '@/types/db'

export function GastoFormModal({ gasto, onClose }: { gasto: Gasto | null; onClose: () => void }) {
  const f = useFormat()
  const guardar = useGuardarGasto()
  const eliminar = useEliminarGasto()
  const [descripcion, setDescripcion] = useState(gasto?.descripcion ?? '')
  const [monto, setMonto] = useState(gasto ? numToInput(gasto.monto, 2) : '')
  const [categoria, setCategoria] = useState<CategoriaGasto>(gasto?.categoria ?? 'servicios')
  const [fecha, setFecha] = useState(gasto?.fecha ?? claveDia(new Date()))
  const [metodo, setMetodo] = useState<MetodoPago>(gasto?.metodo ?? 'efectivo')
  const [fijo, setFijo] = useState(gasto?.fijo ?? false)
  const [nota, setNota] = useState(gasto?.nota ?? '')
  const [error, setError] = useState<string | null>(null)

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const m = parseNum(monto)
    if (!descripcion.trim()) return setError('Escribe en qué se gastó.')
    if (m === null || m <= 0) return setError('El monto debe ser mayor a 0.')
    if (!fecha) return setError('Elige la fecha.')
    guardar.mutate(
      { id: gasto?.id, descripcion: descripcion.trim(), monto: m, categoria, fecha, metodo, fijo, nota: nota.trim() || null },
      {
        onSuccess: () => {
          toast.success(gasto ? 'Gasto actualizado' : `Gasto de ${f.money(m)} registrado`)
          onClose()
        },
      },
    )
  }

  const borrar = () => {
    if (!gasto || !confirm(`¿Eliminar el gasto "${gasto.descripcion}"?`)) return
    eliminar.mutate(gasto.id, {
      onSuccess: () => {
        toast.success('Gasto eliminado')
        onClose()
      },
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={gasto ? 'Editar gasto' : 'Nuevo gasto'}
      description="Las compras de insumos regístralas en Insumos → “Compra”: así también sube tu stock."
      footer={
        <>
          {gasto && (
            <Button variant="ghost" className="mr-auto text-red-600 hover:bg-red-50 hover:text-red-700" onClick={borrar} disabled={eliminar.isPending}>
              Eliminar
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="form-gasto" disabled={guardar.isPending}>
            {guardar.isPending ? 'Guardando…' : 'Guardar'}
          </Button>
        </>
      }
    >
      <form id="form-gasto" onSubmit={onSubmit} className="space-y-4">
        <Field label="Concepto" htmlFor="gs-desc">
          <Input id="gs-desc" autoFocus placeholder="Ej. Recibo de luz, gasolina, cajas de regalo…" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Monto" htmlFor="gs-monto">
            <NumberInput id="gs-monto" placeholder="0.00" value={monto} onChange={(e) => setMonto(e.target.value)} />
          </Field>
          <Field label="Fecha" htmlFor="gs-fecha">
            <Input id="gs-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Categoría" htmlFor="gs-cat">
            <Select id="gs-cat" value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaGasto)}>
              {CATEGORIAS_GASTO.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Método" htmlFor="gs-metodo">
            <Select id="gs-metodo" value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPago)}>
              {METODOS_PAGO.map((x) => (
                <option key={x.value} value={x.value}>
                  {x.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Checkbox checked={fijo} onChange={setFijo} label="Es un gasto fijo" hint="Se repite cada mes (renta, internet, luz…). Te ayuda a calcular tu punto de equilibrio." />
        <Field label="Nota" htmlFor="gs-nota">
          <Input id="gs-nota" placeholder="Opcional" value={nota} onChange={(e) => setNota(e.target.value)} />
        </Field>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </form>
    </Modal>
  )
}
