import { useNavigate } from 'react-router'
import { Cake, MessageCircle, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useEliminarCliente } from '@/api/clientes'
import { useConfig } from '@/api/config'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { useFormat } from '@/hooks/useFormat'
import { whatsappUrl } from '@/lib/pedidos'
import type { Cliente } from '@/types/db'
import { PedidoCard } from '../pedidos/PedidoCard'
import { diasParaCumple, type ResumenCliente } from './resumenClientes'

export function ClienteDetalleModal({
  cliente: c,
  resumen,
  onClose,
  onEditar,
}: {
  cliente: Cliente
  resumen: ResumenCliente | undefined
  onClose: () => void
  onEditar: () => void
}) {
  const f = useFormat()
  const { config } = useConfig()
  const navigate = useNavigate()
  const eliminar = useEliminarCliente()
  const wa = whatsappUrl(c.telefono, config.prefijo_telefono)
  const dias = diasParaCumple(c)

  const borrar = () => {
    if (!confirm(`¿Eliminar a ${c.nombre}?`)) return
    eliminar.mutate(c.id, {
      onSuccess: () => {
        toast.success('Cliente eliminado')
        onClose()
      },
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={c.nombre}
      description={c.telefono ?? 'Sin teléfono'}
      footer={
        <div className="flex w-full flex-wrap justify-between gap-2">
          <Button variant="ghost" className="text-red-600 hover:bg-red-50" onClick={borrar} disabled={(resumen?.pedidos.length ?? 0) > 0}>
            <Trash2 /> Eliminar
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onEditar}>
              <Pencil /> Editar
            </Button>
            <Button onClick={() => navigate(`/pedidos?nuevo=1&cliente=${c.id}`)}>
              <Plus /> Nuevo pedido
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">
          {wa && (
            <a
              href={wa}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <MessageCircle className="size-4" /> WhatsApp
            </a>
          )}
          {c.telefono && (
            <a
              href={`tel:${c.telefono.replace(/\s/g, '')}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              <Phone className="size-4" /> Llamar
            </a>
          )}
          {dias !== null && (
            <span className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-pink-50 px-3 text-sm text-pink-700">
              <Cake className="size-4" />
              {dias === 0 ? '¡Cumple hoy!' : `Cumple en ${dias} días`}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Dato label="Pedidos" valor={String(resumen?.numPedidos ?? 0)} />
          <Dato label="Total comprado" valor={f.money(resumen?.totalGastado ?? 0)} />
          <Dato label="Saldo pendiente" valor={f.money(resumen?.saldo ?? 0)} alerta={(resumen?.saldo ?? 0) > 0} />
          <Dato label="Propinas" valor={f.money(resumen?.propinas ?? 0)} />
        </div>

        {resumen?.favoritos.length ? (
          <p className="text-sm text-stone-600">
            <span className="text-stone-400">Lo que más pide:</span>{' '}
            {resumen.favoritos.map((x) => `${x.descripcion} (${f.num(x.cantidad)})`).join(', ')}
          </p>
        ) : null}

        {c.notas && <p className="rounded-xl bg-amber-50/70 px-4 py-3 text-sm whitespace-pre-wrap text-stone-700">{c.notas}</p>}

        <div>
          <h3 className="mb-2 text-sm font-semibold text-stone-900">Historial de pedidos</h3>
          {!resumen?.pedidos.length ? (
            <p className="rounded-xl border border-dashed border-stone-200 px-4 py-6 text-center text-sm text-stone-500">Aún no tiene pedidos.</p>
          ) : (
            <div className="space-y-2">
              {resumen.pedidos.map((p) => (
                <PedidoCard key={p.id} pedido={p} mostrarFecha compacto onAbrir={() => navigate(`/pedidos?pedido=${p.id}`)} />
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}

function Dato({ label, valor, alerta }: { label: string; valor: string; alerta?: boolean }) {
  return (
    <div className="rounded-xl bg-stone-50 p-3">
      <p className="text-xs text-stone-500">{label}</p>
      <p className={alerta ? 'font-semibold text-red-600 tabular-nums' : 'font-semibold text-stone-900 tabular-nums'}>{valor}</p>
    </div>
  )
}
