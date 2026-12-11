import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Cake, MessageCircle, Plus, Search, Users } from 'lucide-react'
import { useClientes } from '@/api/clientes'
import { useConfig } from '@/api/config'
import { usePedidos } from '@/api/pedidos'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { EmptyState, ErrorBox, PantallaCarga } from '@/components/ui/feedback'
import { Input, Segmented } from '@/components/ui/form'
import { useFormat } from '@/hooks/useFormat'
import { whatsappUrl } from '@/lib/pedidos'
import { normalizar } from '@/lib/utils'
import { ClienteDetalleModal } from './ClienteDetalleModal'
import { ClienteFormModal } from './ClienteFormModal'
import { diasParaCumple, resumirClientes } from './resumenClientes'

type Orden = 'nombre' | 'recientes' | 'compras' | 'saldo'

export default function ClientesPage() {
  const f = useFormat()
  const { config } = useConfig()
  const { data: clientes = [], isLoading, error } = useClientes()
  const { data: pedidos = [] } = usePedidos()
  const [params, setParams] = useSearchParams()
  const detalleId = params.get('cliente')
  const [busqueda, setBusqueda] = useState('')
  const [orden, setOrden] = useState<Orden>('nombre')
  const [formId, setFormId] = useState<string | 'nuevo' | null>(null)

  const resumen = useMemo(() => resumirClientes(pedidos), [pedidos])

  const visibles = useMemo(() => {
    const q = normalizar(busqueda.trim())
    const lista = clientes.filter((c) => !q || normalizar(`${c.nombre} ${c.telefono ?? ''} ${c.notas ?? ''}`).includes(q))
    return lista.sort((a, b) => {
      const ra = resumen.get(a.id)
      const rb = resumen.get(b.id)
      if (orden === 'recientes') return (rb?.ultimo ?? '').localeCompare(ra?.ultimo ?? '')
      if (orden === 'compras') return (rb?.totalGastado ?? 0) - (ra?.totalGastado ?? 0)
      if (orden === 'saldo') return (rb?.saldo ?? 0) - (ra?.saldo ?? 0)
      return a.nombre.localeCompare(b.nombre)
    })
  }, [clientes, busqueda, orden, resumen])

  const cumples = useMemo(
    () =>
      clientes
        .map((c) => ({ c, dias: diasParaCumple(c) }))
        .filter((x): x is { c: (typeof clientes)[number]; dias: number } => x.dias !== null && x.dias <= 30)
        .sort((a, b) => a.dias - b.dias),
    [clientes],
  )

  const abrir = (id: string | null) => {
    const p = new URLSearchParams(params)
    if (id) p.set('cliente', id)
    else p.delete('cliente')
    setParams(p, { replace: true })
  }

  const detalle = detalleId ? clientes.find((c) => c.id === detalleId) : undefined
  const clienteForm = formId && formId !== 'nuevo' ? (clientes.find((c) => c.id === formId) ?? null) : null

  return (
    <>
      <PageHeader
        title="Clientes"
        description={`${clientes.length} clientes · se crean solos al registrar pedidos`}
        actions={
          <Button onClick={() => setFormId('nuevo')}>
            <Plus /> Nuevo cliente
          </Button>
        }
      />

      {cumples.length > 0 && (
        <Card className="mb-4">
          <CardHeader title="Cumpleaños próximos" description="Próximos 30 días: buen momento para ofrecer algo especial." icon={<Cake className="size-5" />} />
          <CardBody className="flex flex-wrap gap-2">
            {cumples.map(({ c, dias }) => (
              <button
                key={c.id}
                onClick={() => abrir(c.id)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-pink-50 px-3 py-1.5 text-sm text-pink-800 hover:bg-pink-100"
              >
                {c.nombre}
                <span className="text-xs text-pink-600">{dias === 0 ? 'hoy' : `en ${dias} d`}</span>
              </button>
            ))}
          </CardBody>
        </Card>
      )}

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative md:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
          <Input placeholder="Buscar por nombre, teléfono o nota…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="pl-9" />
        </div>
        <Segmented
          value={orden}
          onChange={setOrden}
          options={[
            { value: 'nombre', label: 'A–Z' },
            { value: 'recientes', label: 'Recientes' },
            { value: 'compras', label: 'Más compran' },
            { value: 'saldo', label: 'Con saldo' },
          ]}
        />
      </div>

      {isLoading ? (
        <PantallaCarga />
      ) : error ? (
        <ErrorBox error={error} />
      ) : clientes.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users />}
            title="Aún no tienes clientes"
            description="Se agregan automáticamente cuando registras un pedido, o puedes crearlos aquí."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-stone-100">
            {visibles.map((c) => {
              const r = resumen.get(c.id)
              const wa = whatsappUrl(c.telefono, config.prefijo_telefono)
              return (
                <li
                  key={c.id}
                  onClick={() => abrir(c.id)}
                  className="flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-50/60"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-100 font-semibold text-brand-800 uppercase">
                    {c.nombre.charAt(0)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-stone-900">{c.nombre}</p>
                    <p className="truncate text-xs text-stone-500">
                      {c.telefono ?? 'Sin teléfono'}
                      {r?.ultimo && ` · último pedido ${f.fechaCorta(r.ultimo)}`}
                    </p>
                  </div>
                  <div className="hidden text-right text-sm sm:block">
                    <p className="font-medium text-stone-900 tabular-nums">{f.money(r?.totalGastado ?? 0)}</p>
                    <p className="text-xs text-stone-500">{r?.numPedidos ?? 0} pedidos</p>
                  </div>
                  {(r?.saldo ?? 0) > 0 && <Badge tono="danger">Debe {f.money(r!.saldo)}</Badge>}
                  {wa && (
                    <a
                      href={wa}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="grid size-9 shrink-0 place-items-center rounded-lg text-emerald-600 hover:bg-emerald-50"
                      aria-label={`WhatsApp a ${c.nombre}`}
                    >
                      <MessageCircle className="size-4" />
                    </a>
                  )}
                </li>
              )
            })}
            {visibles.length === 0 && <EmptyState title="Sin resultados" className="py-8" />}
          </ul>
        </Card>
      )}

      {detalle && formId === null && (
        <ClienteDetalleModal cliente={detalle} resumen={resumen.get(detalle.id)} onClose={() => abrir(null)} onEditar={() => setFormId(detalle.id)} />
      )}
      {formId !== null && (formId === 'nuevo' || clienteForm) && (
        <ClienteFormModal key={formId} cliente={clienteForm} onClose={() => setFormId(null)} />
      )}
    </>
  )
}
