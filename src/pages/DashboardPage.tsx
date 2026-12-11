import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { AlertTriangle, ArrowRight, ClipboardList, Flame, HandCoins, Plus, Truck, Wallet } from 'lucide-react'
import { useConfig } from '@/api/config'
import { useInsumos } from '@/api/insumos'
import { usePedidos } from '@/api/pedidos'
import { useProducciones, useRecetas } from '@/api/recetas'
import { Card, CardBody, CardHeader, Stat } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/feedback'
import { useFormat } from '@/hooks/useFormat'
import { claveDia, estaAtrasado, inicioDelDia, sumarDias, totalesPedido } from '@/lib/pedidos'
import { requiereReposicion, sugerenciaCompra } from '@/lib/stock'
import { BarraStock } from '@/pages/insumos/EstadoStockBadge'
import { PorCaducar, useAlertasCaducidad } from '@/pages/insumos/PorCaducar'
import { PedidoCard } from '@/pages/pedidos/PedidoCard'
import type { Pedido } from '@/types/db'

function saludo() {
  const h = new Date().getHours()
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'
}

export default function DashboardPage() {
  const f = useFormat()
  const { config } = useConfig()
  const { data: insumos = [] } = useInsumos()
  const { data: recetas = [] } = useRecetas()
  const { data: producciones = [] } = useProducciones(6)
  const { data: pedidos = [] } = usePedidos()
  const navigate = useNavigate()

  const bajos = useMemo(() => insumos.filter(requiereReposicion), [insumos])
  const caducidades = useAlertasCaducidad()
  const valorInventario = useMemo(
    () => insumos.reduce((s, i) => s + Math.max(i.stock_actual, 0) * i.costo_unitario, 0),
    [insumos],
  )
  const costoReposicion = bajos.reduce((s, i) => s + sugerenciaCompra(i) * i.costo_unitario, 0)

  const resumen = useMemo(() => {
    const hoyClave = claveDia(new Date())
    const limite = sumarDias(inicioDelDia(), 8)
    let hoyN = 0
    let atrasados = 0
    let semana = 0
    let porCobrar = 0
    let entregadosPorCobrar = 0
    const proximos: Pedido[] = []
    for (const p of pedidos) {
      const t = totalesPedido(p)
      if (p.estado !== 'cancelado' && t.saldo > 0) {
        porCobrar += t.saldo
        if (t.porCobrar) entregadosPorCobrar++
      }
      if (!t.activo) continue
      const fecha = new Date(p.fecha_entrega)
      if (estaAtrasado(p)) atrasados++
      if (claveDia(fecha) === hoyClave) hoyN++
      if (fecha >= inicioDelDia() && fecha < limite) semana++
      if (fecha < limite) proximos.push(p)
    }
    return { hoy: hoyN, atrasados, semana, porCobrar, entregadosPorCobrar, proximos }
  }, [pedidos])
  const hoy = new Intl.DateTimeFormat(f.locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-stone-500 first-letter:uppercase">{hoy}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
          {saludo()}, {config.nombre_negocio}
        </h1>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Entregas hoy"
          value={resumen.hoy}
          icon={<Truck />}
          hint={resumen.atrasados ? `${resumen.atrasados} atrasados` : `${resumen.semana} en los próximos 7 días`}
          tone={resumen.atrasados ? 'warning' : 'neutral'}
        />
        <Stat
          label="Por cobrar"
          value={f.money(resumen.porCobrar)}
          icon={<HandCoins />}
          tone={resumen.porCobrar > 0 ? 'warning' : 'success'}
          hint={resumen.entregadosPorCobrar ? `${resumen.entregadosPorCobrar} entregados sin liquidar` : 'Todo cobrado'}
        />
        <Stat
          label="Por reponer"
          value={bajos.length}
          hint={bajos.length ? `≈ ${f.money(costoReposicion)} en compras` : 'Todo en orden'}
          icon={<AlertTriangle />}
          tone={bajos.length ? 'warning' : 'success'}
        />
        <Stat label="Valor del inventario" value={f.money(valorInventario)} icon={<Wallet />} hint={`${recetas.length} recetas`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Próximas entregas"
            description="Atrasados y próximos 7 días"
            icon={<ClipboardList className="size-5" />}
            action={
              <Link to="/pedidos?nuevo=1" className="flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
                <Plus className="size-4" /> Pedido
              </Link>
            }
          />
          <CardBody>
            {resumen.proximos.length === 0 ? (
              <EmptyState title="Sin entregas próximas" description="Registra un pedido para verlo aquí." className="py-6" />
            ) : (
              <div className="space-y-2">
                {resumen.proximos.slice(0, 6).map((p) => (
                  <PedidoCard key={p.id} pedido={p} mostrarFecha onAbrir={() => navigate(`/pedidos?pedido=${p.id}`)} />
                ))}
                {resumen.proximos.length > 6 && (
                  <Link to="/pedidos" className="block pt-1 text-center text-sm font-medium text-brand-700 hover:underline">
                    Ver los {resumen.proximos.length} pedidos
                  </Link>
                )}
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Por reponer"
            icon={<AlertTriangle className="size-5" />}
            action={
              bajos.length > 0 && (
                <Link to="/insumos?filtro=bajo" className="text-sm font-medium text-brand-700 hover:underline">
                  Ver todo
                </Link>
              )
            }
          />
          <CardBody>
            {bajos.length === 0 ? (
              <p className="text-sm text-stone-500">Ningún insumo bajo el mínimo.</p>
            ) : (
              <ul className="space-y-3">
                {bajos.slice(0, 6).map((i) => (
                  <li key={i.id}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="truncate font-medium text-stone-800">{i.nombre}</span>
                      <span className="text-stone-500 tabular-nums">
                        {f.cantidad(i.stock_actual, i.unidad)} / {f.cantidad(i.stock_minimo, i.unidad)}
                      </span>
                    </div>
                    <BarraStock insumo={i} className="mt-1" />
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      <PorCaducar alertas={caducidades} limite={5} />

      <Card>
        <CardHeader
          title="Últimas producciones"
          icon={<Flame className="size-5" />}
          action={
            <Link to="/recetas" className="flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
              Recetas <ArrowRight className="size-4" />
            </Link>
          }
        />
        <CardBody>
          {producciones.length === 0 ? (
            <EmptyState
              title="Sin producciones registradas"
              description='Al hornear, abre la receta y pulsa "Producir" para descontar los insumos del stock.'
              className="py-6"
            />
          ) : (
            <ul className="divide-y divide-stone-100">
              {producciones.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="grid size-8 place-items-center rounded-lg bg-brand-100 text-brand-700">
                    <Flame className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-stone-800">{p.receta_nombre}</p>
                    <p className="text-xs text-stone-500">
                      {f.fecha(p.fecha)} · {f.num(p.unidades)} unidades ({f.num(p.lotes)} {p.lotes === 1 ? 'lote' : 'lotes'})
                    </p>
                  </div>
                  <span className="text-stone-600 tabular-nums">{f.money(p.costo_insumos)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
