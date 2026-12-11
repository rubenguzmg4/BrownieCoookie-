import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { AlertTriangle, CalendarDays, ClipboardList, HandCoins, Plus, Search, Truck } from 'lucide-react'
import { usePedidos } from '@/api/pedidos'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, Stat } from '@/components/ui/card'
import { EmptyState, ErrorBox, PantallaCarga } from '@/components/ui/feedback'
import { Input, Segmented } from '@/components/ui/form'
import { useFormat } from '@/hooks/useFormat'
import { claveDia, estaAtrasado, etiquetaDia, inicioDelDia, sumarDias, totalesPedido } from '@/lib/pedidos'
import { normalizar } from '@/lib/utils'
import type { Pedido } from '@/types/db'
import { CalendarioPedidos } from './CalendarioPedidos'
import { PedidoCard } from './PedidoCard'
import { PedidoDetalleModal } from './PedidoDetalleModal'
import { PedidoFormModal, type PedidoFormInicial } from './PedidoFormModal'

type Vista = 'agenda' | 'calendario' | 'cobrar' | 'historial'

export default function PedidosPage() {
  const f = useFormat()
  const { data: pedidos = [], isLoading, error } = usePedidos()
  const [params, setParams] = useSearchParams()
  const vista = (params.get('vista') as Vista) || 'agenda'
  const detalleId = params.get('pedido')
  const [busqueda, setBusqueda] = useState('')
  const [form, setForm] = useState<PedidoFormInicial | null>(() =>
    params.get('nuevo') ? { clienteId: params.get('cliente'), comboId: params.get('combo') } : null,
  )

  const setParam = (cambios: Record<string, string | null>) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(cambios)) {
      if (v === null) p.delete(k)
      else p.set(k, v)
    }
    setParams(p, { replace: true })
  }

  const filtrados = useMemo(() => {
    const q = normalizar(busqueda.trim())
    if (!q) return pedidos
    return pedidos.filter((p) =>
      normalizar(
        `${p.numero} ${p.cliente?.nombre ?? ''} ${p.cliente?.telefono ?? ''} ${p.notas ?? ''} ${p.pedido_items.map((i) => i.descripcion).join(' ')}`,
      ).includes(q),
    )
  }, [pedidos, busqueda])

  const stats = useMemo(() => {
    const hoy = claveDia(new Date())
    const en7 = sumarDias(inicioDelDia(), 8)
    let atrasados = 0
    let paraHoy = 0
    let semana = 0
    let porCobrar = 0
    let entregadosPorCobrar = 0
    for (const p of pedidos) {
      const t = totalesPedido(p)
      if (estaAtrasado(p)) atrasados++
      if (t.activo && claveDia(p.fecha_entrega) === hoy) paraHoy++
      if (t.activo && new Date(p.fecha_entrega) >= inicioDelDia() && new Date(p.fecha_entrega) < en7) semana++
      if (p.estado !== 'cancelado' && t.saldo > 0) {
        porCobrar += t.saldo
        if (t.porCobrar) entregadosPorCobrar++
      }
    }
    return { atrasados, paraHoy, semana, porCobrar, entregadosPorCobrar }
  }, [pedidos])

  const detalle = detalleId ? pedidos.find((p) => p.id === detalleId) : undefined

  return (
    <>
      <PageHeader
        title="Pedidos"
        description="Agenda de entregas, cobros y anticipos."
        actions={
          <Button onClick={() => setForm({})}>
            <Plus /> Nuevo pedido
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Atrasados"
          value={stats.atrasados}
          icon={<AlertTriangle />}
          tone={stats.atrasados ? 'warning' : 'success'}
          hint={stats.atrasados ? 'Fecha de entrega vencida' : 'Al día'}
        />
        <Stat label="Para hoy" value={stats.paraHoy} icon={<Truck />} />
        <Stat label="Próximos 7 días" value={stats.semana} icon={<CalendarDays />} />
        <Stat
          label="Por cobrar"
          value={f.money(stats.porCobrar)}
          icon={<HandCoins />}
          tone={stats.porCobrar > 0 ? 'warning' : 'success'}
          hint={stats.entregadosPorCobrar ? `${stats.entregadosPorCobrar} entregados sin liquidar` : undefined}
        />
      </div>

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Segmented
          value={vista}
          onChange={(v) => setParam({ vista: v === 'agenda' ? null : v })}
          options={[
            { value: 'agenda', label: 'Agenda' },
            { value: 'calendario', label: 'Calendario' },
            { value: 'cobrar', label: 'Por cobrar' },
            { value: 'historial', label: 'Historial' },
          ]}
        />
        <div className="relative md:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
          <Input placeholder="Buscar cliente, producto, #…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="pl-9" />
        </div>
      </div>

      {isLoading ? (
        <PantallaCarga />
      ) : error ? (
        <ErrorBox error={error} />
      ) : pedidos.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ClipboardList />}
            title="Aún no hay pedidos"
            description="Registra los pedidos de tus clientes con su fecha de entrega, anticipos y propinas."
            action={
              <Button onClick={() => setForm({})}>
                <Plus /> Registrar el primero
              </Button>
            }
          />
        </Card>
      ) : vista === 'calendario' ? (
        <CalendarioPedidos
          pedidos={filtrados}
          onAbrir={(id) => setParam({ pedido: id })}
          onNuevo={(fecha) => setForm({ fecha })}
        />
      ) : vista === 'cobrar' ? (
        <ListaCobrar pedidos={filtrados} onAbrir={(id) => setParam({ pedido: id })} />
      ) : vista === 'historial' ? (
        <ListaHistorial pedidos={filtrados} onAbrir={(id) => setParam({ pedido: id })} />
      ) : (
        <Agenda pedidos={filtrados} onAbrir={(id) => setParam({ pedido: id })} />
      )}

      {detalle && !form && (
        <PedidoDetalleModal
          pedido={detalle}
          onClose={() => setParam({ pedido: null })}
          onEditar={() => setForm({ pedido: detalle })}
          onRepetir={() => setForm({ pedido: detalle, repetir: true })}
        />
      )}
      {form && (
        <PedidoFormModal
          inicial={form}
          onClose={() => {
            setForm(null)
            if (params.get('nuevo')) setParam({ nuevo: null, cliente: null, combo: null })
          }}
          onGuardado={(id) => {
            setForm(null)
            setParam({ pedido: id, nuevo: null, cliente: null, combo: null })
          }}
        />
      )}
    </>
  )
}

function Grupo({ titulo, pedidos, onAbrir, alerta }: { titulo: string; pedidos: Pedido[]; onAbrir: (id: string) => void; alerta?: boolean }) {
  return (
    <section>
      <h3 className={alerta ? 'mb-2 text-sm font-semibold text-red-700' : 'mb-2 text-sm font-semibold text-stone-700'}>
        {titulo} <span className="font-normal text-stone-400">· {pedidos.length}</span>
      </h3>
      <div className="space-y-2">
        {pedidos.map((p) => (
          <PedidoCard key={p.id} pedido={p} onAbrir={() => onAbrir(p.id)} mostrarFecha={alerta} />
        ))}
      </div>
    </section>
  )
}

function Agenda({ pedidos, onAbrir }: { pedidos: Pedido[]; onAbrir: (id: string) => void }) {
  const f = useFormat()
  const activos = pedidos.filter((p) => totalesPedido(p).activo)
  const inicioHoy = inicioDelDia()
  const atrasados = activos.filter((p) => new Date(p.fecha_entrega) < inicioHoy)
  const grupos = new Map<string, Pedido[]>()
  for (const p of activos) {
    if (new Date(p.fecha_entrega) < inicioHoy) continue
    const k = claveDia(p.fecha_entrega)
    grupos.set(k, [...(grupos.get(k) ?? []), p])
  }
  if (!activos.length)
    return (
      <Card>
        <EmptyState title="Sin pedidos pendientes" description="Todo entregado. Revisa “Por cobrar” o el historial." />
      </Card>
    )
  return (
    <div className="space-y-5">
      {atrasados.length > 0 && <Grupo titulo="Atrasados" pedidos={atrasados} onAbrir={onAbrir} alerta />}
      {[...grupos.entries()].map(([k, lista]) => (
        <Grupo key={k} titulo={etiquetaDia(k, f.locale)} pedidos={lista} onAbrir={onAbrir} />
      ))}
    </div>
  )
}

function ListaCobrar({ pedidos, onAbrir }: { pedidos: Pedido[]; onAbrir: (id: string) => void }) {
  const lista = pedidos
    .filter((p) => p.estado !== 'cancelado' && totalesPedido(p).saldo > 0)
    .sort((a, b) => {
      const ea = a.estado === 'entregado' ? 0 : 1
      const eb = b.estado === 'entregado' ? 0 : 1
      return ea - eb || a.fecha_entrega.localeCompare(b.fecha_entrega)
    })
  const entregados = lista.filter((p) => p.estado === 'entregado')
  const otros = lista.filter((p) => p.estado !== 'entregado')
  if (!lista.length)
    return (
      <Card>
        <EmptyState icon={<HandCoins />} title="Nada por cobrar" description="Todos los pedidos están liquidados." />
      </Card>
    )
  return (
    <div className="space-y-5">
      {entregados.length > 0 && <Grupo titulo="Entregados por cobrar" pedidos={entregados} onAbrir={onAbrir} alerta />}
      {otros.length > 0 && <Grupo titulo="Pendientes de entregar con saldo" pedidos={otros} onAbrir={onAbrir} />}
    </div>
  )
}

function ListaHistorial({ pedidos, onAbrir }: { pedidos: Pedido[]; onAbrir: (id: string) => void }) {
  const [limite, setLimite] = useState(50)
  const lista = pedidos
    .filter((p) => p.estado === 'entregado' || p.estado === 'cancelado')
    .sort((a, b) => b.fecha_entrega.localeCompare(a.fecha_entrega))
  if (!lista.length)
    return (
      <Card>
        <EmptyState title="Historial vacío" description="Aquí aparecerán los pedidos entregados y cancelados." />
      </Card>
    )
  return (
    <div className="space-y-2">
      {lista.slice(0, limite).map((p) => (
        <PedidoCard key={p.id} pedido={p} onAbrir={() => onAbrir(p.id)} mostrarFecha />
      ))}
      {lista.length > limite && (
        <div className="pt-2 text-center">
          <Button variant="outline" onClick={() => setLimite((l) => l + 50)}>
            Ver más ({lista.length - limite})
          </Button>
        </div>
      )}
    </div>
  )
}
