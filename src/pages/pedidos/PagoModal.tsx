import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { useRegistrarPago } from '@/api/pedidos'
import { Button } from '@/components/ui/button'
import { Field, Input, NumberInput, Segmented, Select } from '@/components/ui/form'
import { Modal } from '@/components/ui/modal'
import { useFormat } from '@/hooks/useFormat'
import { claveDia, METODOS_PAGO, TIPOS_PAGO, tipoPagoSugerido, totalesPedido } from '@/lib/pedidos'
import { numToInput, parseNum } from '@/lib/utils'
import type { MetodoPago, Pedido, TipoPago } from '@/types/db'

/** Registrar anticipo, abono o liquidación (y propina opcional). */
export function PagoModal({ pedido, soloPropina = false, onClose }: { pedido: Pedido; soloPropina?: boolean; onClose: () => void }) {
  const f = useFormat()
  const registrar = useRegistrarPago()
  const t = totalesPedido(pedido)
  const [monto, setMonto] = useState(soloPropina ? '' : numToInput(Math.max(t.saldo, 0), 2))
  const [tipoManual, setTipoManual] = useState<TipoPago | null>(null)
  const [metodo, setMetodo] = useState<MetodoPago>('efectivo')
  const [fecha, setFecha] = useState(claveDia(new Date()))
  const [nota, setNota] = useState('')
  const [propina, setPropina] = useState('')
  const [error, setError] = useState<string | null>(null)

  const m = parseNum(monto) ?? 0
  const tipo = tipoManual ?? tipoPagoSugerido(pedido, m)
  const p = parseNum(propina) ?? 0

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (m < 0 || p < 0) return setError('Los montos no pueden ser negativos.')
    if (m === 0 && p === 0) return setError('Escribe un monto o una propina.')
    if (m > t.saldo + 0.001 && !soloPropina)
      return setError(`El pago supera el saldo (${f.money(t.saldo)}). Si te dejaron de más, regístralo como propina.`)
    // Hora actual si es hoy; mediodía si es otra fecha.
    const fechaIso = fecha === claveDia(new Date()) ? new Date().toISOString() : new Date(`${fecha}T12:00`).toISOString()
    registrar.mutate(
      {
        pedido_id: pedido.id,
        monto: m,
        tipo,
        metodo,
        fecha: fechaIso,
        nota: nota.trim() || null,
        propinaNueva: p,
        propinaActual: pedido.propina,
      },
      {
        onSuccess: () => {
          toast.success(m > 0 ? `Pago de ${f.money(m)} registrado` : 'Propina registrada')
          onClose()
        },
      },
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={soloPropina ? 'Registrar propina' : 'Registrar pago'}
      description={`Pedido #${pedido.numero} · Total ${f.money(t.total)} · Pagado ${f.money(t.pagado)} · Saldo ${f.money(t.saldo)}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="form-pago" disabled={registrar.isPending}>
            {registrar.isPending ? 'Guardando…' : 'Registrar'}
          </Button>
        </>
      }
    >
      <form id="form-pago" onSubmit={onSubmit} className="space-y-4">
        {!soloPropina && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Monto" htmlFor="pg-monto">
                <NumberInput id="pg-monto" autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} />
              </Field>
              <Field label="Fecha" htmlFor="pg-fecha">
                <Input id="pg-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
              </Field>
            </div>
            <div className="space-y-1.5">
              <span className="block text-sm font-medium text-stone-700">Tipo</span>
              <Segmented value={tipo} onChange={setTipoManual} options={TIPOS_PAGO} />
            </div>
            <Field label="Método" htmlFor="pg-metodo">
              <Select id="pg-metodo" value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPago)}>
                {METODOS_PAGO.map((x) => (
                  <option key={x.value} value={x.value}>
                    {x.label}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        )}
        <Field
          label={soloPropina ? 'Propina' : 'Propina (opcional)'}
          htmlFor="pg-propina"
          hint={pedido.propina > 0 ? `Ya registrada: ${f.money(pedido.propina)}. Se sumará.` : 'Se guarda aparte; no cuenta para el saldo.'}
        >
          <NumberInput id="pg-propina" autoFocus={soloPropina} placeholder="0.00" value={propina} onChange={(e) => setPropina(e.target.value)} />
        </Field>
        {!soloPropina && (
          <Field label="Nota" htmlFor="pg-nota">
            <Input id="pg-nota" placeholder="Opcional (ej. referencia de transferencia)" value={nota} onChange={(e) => setNota(e.target.value)} />
          </Field>
        )}
        {!soloPropina && m > 0 && (
          <p className="rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-600">
            Saldo después de este pago: <strong className="text-stone-900">{f.money(Math.max(t.saldo - m, 0))}</strong>
          </p>
        )}
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </form>
    </Modal>
  )
}
