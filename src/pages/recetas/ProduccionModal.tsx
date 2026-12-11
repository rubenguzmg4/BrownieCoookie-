import { useState, type FormEvent } from 'react'
import { AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { useRegistrarProduccion } from '@/api/recetas'
import { Button } from '@/components/ui/button'
import { Field, Input, NumberInput } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { useFormat } from '@/hooks/useFormat'
import { costearReceta } from '@/lib/costeo'
import { parseNum } from '@/lib/utils'
import type { Configuracion, Insumo, Receta } from '@/types/db'

/** Registra un horneado: descuenta del stock los insumos de la receta × lotes. */
export function ProduccionModal({
  receta,
  insumosPorId,
  config,
  lotesIniciales,
  onClose,
}: {
  receta: Receta
  insumosPorId: Map<string, Insumo>
  config: Configuracion
  lotesIniciales: number
  onClose: () => void
}) {
  const f = useFormat()
  const registrar = useRegistrarProduccion()
  const [lotes, setLotes] = useState(String(lotesIniciales))
  const [nota, setNota] = useState('')
  const l = parseNum(lotes) ?? 0
  const costeo = costearReceta(receta, receta.receta_items, insumosPorId, config, l > 0 ? l : 1)
  const faltantes = costeo.lineas.filter((ln) => ln.insumo && ln.insumo.stock_actual < ln.cantidad)

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (l <= 0) return
    registrar.mutate(
      { receta_id: receta.id, lotes: l, nota: nota.trim() || null },
      {
        onSuccess: () => {
          toast.success(`Producción registrada: ${f.num(costeo.unidades)} ${receta.unidad_rendimiento}. Stock actualizado.`)
          onClose()
        },
      },
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Producir: ${receta.nombre}`}
      description="Se descontarán del inventario los insumos usados."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="form-produccion" disabled={registrar.isPending || l <= 0}>
            {registrar.isPending ? 'Registrando…' : 'Registrar producción'}
          </Button>
        </>
      }
    >
      <form id="form-produccion" onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Lotes (veces la receta)"
            htmlFor="p-lotes"
            hint={`= ${f.num(costeo.unidades)} ${receta.unidad_rendimiento}`}
          >
            <NumberInput id="p-lotes" value={lotes} onChange={(e) => setLotes(e.target.value)} />
          </Field>
          <Field label="Nota" htmlFor="p-nota">
            <Input id="p-nota" placeholder="Opcional (ej. para pedido de Ana)" value={nota} onChange={(e) => setNota(e.target.value)} />
          </Field>
        </div>

        {faltantes.length > 0 && (
          <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <span>
              No alcanza el stock registrado de: {faltantes.map((x) => x.insumo?.nombre).join(', ')}. Puedes registrar igual (quedará
              en negativo) y luego corregirlo con un conteo.
            </span>
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-stone-200">
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-left text-xs text-stone-500">
              <tr>
                <th className="px-3 py-2 font-medium">Insumo</th>
                <th className="px-3 py-2 font-medium">Se usa</th>
                <th className="px-3 py-2 font-medium">Quedará</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {costeo.lineas.map((ln, idx) => {
                if (!ln.insumo) return null
                const queda = ln.insumo.stock_actual - ln.cantidad
                return (
                  <tr key={`${ln.insumo_id}-${idx}`}>
                    <td className="px-3 py-2 font-medium text-stone-800">{ln.insumo.nombre}</td>
                    <td className="px-3 py-2 tabular-nums">{f.cantidad(ln.cantidad, ln.insumo.unidad)}</td>
                    <td className={queda < 0 ? 'px-3 py-2 text-red-600 tabular-nums' : 'px-3 py-2 text-stone-600 tabular-nums'}>
                      {f.cantidad(queda, ln.insumo.unidad)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-stone-500">
          Costo de insumos de esta producción: <strong className="text-stone-800">{f.money(costeo.costoInsumos)}</strong>
        </p>
      </form>
    </Modal>
  )
}
