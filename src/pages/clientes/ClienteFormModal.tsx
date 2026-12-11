import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { useGuardarCliente } from '@/api/clientes'
import { Button } from '@/components/ui/button'
import { Field, Input, Textarea } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import type { Cliente } from '@/types/db'

export function ClienteFormModal({ cliente, onClose }: { cliente: Cliente | null; onClose: () => void }) {
  const guardar = useGuardarCliente()
  const [nombre, setNombre] = useState(cliente?.nombre ?? '')
  const [telefono, setTelefono] = useState(cliente?.telefono ?? '')
  const [cumple, setCumple] = useState(cliente?.cumpleanos ?? '')
  const [notas, setNotas] = useState(cliente?.notas ?? '')
  const [error, setError] = useState<string | null>(null)

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!nombre.trim()) return setError('Escribe el nombre.')
    guardar.mutate(
      {
        id: cliente?.id,
        nombre: nombre.trim(),
        telefono: telefono.trim() || null,
        cumpleanos: cumple || null,
        notas: notas.trim() || null,
      },
      {
        onSuccess: () => {
          toast.success(cliente ? 'Cliente actualizado' : 'Cliente creado')
          onClose()
        },
      },
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={cliente ? 'Editar cliente' : 'Nuevo cliente'}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="form-cliente" disabled={guardar.isPending}>
            {guardar.isPending ? 'Guardando…' : 'Guardar'}
          </Button>
        </>
      }
    >
      <form id="form-cliente" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" htmlFor="cl-nombre" className="sm:col-span-2">
          <Input id="cl-nombre" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </Field>
        <Field label="Teléfono" htmlFor="cl-tel" hint="Con código de país si es de otro país (+…)">
          <Input id="cl-tel" type="tel" inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
        </Field>
        <Field label="Cumpleaños" htmlFor="cl-cumple" hint="Opcional, para felicitarle">
          <Input id="cl-cumple" type="date" value={cumple} onChange={(e) => setCumple(e.target.value)} />
        </Field>
        <Field label="Notas" htmlFor="cl-notas" className="sm:col-span-2">
          <Textarea
            id="cl-notas"
            rows={3}
            placeholder="Alergias, sabores favoritos, cómo te conoció…"
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
          />
        </Field>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">{error}</p>}
      </form>
    </Modal>
  )
}
