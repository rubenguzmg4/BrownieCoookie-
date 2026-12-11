import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { useGuardarConfig } from '@/api/config'
import { Button } from '@/components/ui/button'
import { Field, NumberInput } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { numToInput, parseNum } from '@/lib/utils'
import type { Configuracion } from '@/types/db'

export function MetasModal({ config, onClose }: { config: Configuracion; onClose: () => void }) {
  const guardar = useGuardarConfig()
  const [fijos, setFijos] = useState(numToInput(config.gastos_fijos_mensuales, 2))
  const [meta, setMeta] = useState(numToInput(config.meta_ganancia_mensual, 2))
  const [error, setError] = useState<string | null>(null)

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const vf = parseNum(fijos) ?? 0
    const vm = parseNum(meta) ?? 0
    if (vf < 0 || vm < 0) return setError('Los montos no pueden ser negativos.')
    guardar.mutate(
      { gastos_fijos_mensuales: vf, meta_ganancia_mensual: vm },
      {
        onSuccess: () => {
          toast.success('Meta actualizada')
          onClose()
        },
      },
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Meta mensual"
      description="Se usa para el punto de equilibrio y el avance del mes."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="form-metas" disabled={guardar.isPending}>
            {guardar.isPending ? 'Guardando…' : 'Guardar'}
          </Button>
        </>
      }
    >
      <form id="form-metas" onSubmit={onSubmit} className="space-y-4">
        <Field
          label="Gastos fijos al mes"
          htmlFor="mt-fijos"
          hint="Lo que pagas aunque no vendas: renta, luz, gas, internet, suscripciones…"
        >
          <NumberInput id="mt-fijos" autoFocus placeholder="0.00" value={fijos} onChange={(e) => setFijos(e.target.value)} />
        </Field>
        <Field
          label="Ganancia extra que quieres al mes"
          htmlFor="mt-meta"
          hint="Además de tu mano de obra (que ya va dentro del costo de cada receta)."
        >
          <NumberInput id="mt-meta" placeholder="0.00" value={meta} onChange={(e) => setMeta(e.target.value)} />
        </Field>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </form>
    </Modal>
  )
}
