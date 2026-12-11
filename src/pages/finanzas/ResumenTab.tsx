import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Download, Info, Target, Wallet } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader, Stat } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/feedback'
import { Segmented } from '@/components/ui/form'
import type { Formateadores } from '@/lib/format'
import { aFecha, etiquetaGasto, movimientosACsv, type Finanzas, type MovimientoDinero } from '@/lib/finanzas'
import { METODOS_PAGO } from '@/lib/pedidos'
import type { Configuracion } from '@/types/db'
import { BarraSegmentada, BarrasHorizontales, COLORES, GraficaFlujo } from './graficas'
import { MetasModal } from './MetasModal'

const TIPOS_MOV: Record<MovimientoDinero['tipo'], { label: string; tono: 'success' | 'info' | 'warning' | 'neutral' }> = {
  cobro: { label: 'Cobro', tono: 'success' },
  propina: { label: 'Propina', tono: 'info' },
  compra: { label: 'Compra', tono: 'warning' },
  gasto: { label: 'Gasto', tono: 'neutral' },
}

export function ResumenTab({
  fin,
  finMes,
  porCobrar,
  config,
  f,
  nombrePeriodo,
}: {
  fin: Finanzas
  finMes: Finanzas
  porCobrar: number
  config: Configuracion
  f: Formateadores
  nombrePeriodo: string
}) {
  const [metas, setMetas] = useState(false)
  const [filtro, setFiltro] = useState<'todos' | 'entradas' | 'salidas'>('todos')
  const [limite, setLimite] = useState(25)

  const movs = useMemo(
    () => fin.movimientos.filter((m) => filtro === 'todos' || (filtro === 'entradas' ? m.monto > 0 : m.monto < 0)),
    [fin.movimientos, filtro],
  )

  const exportar = () => {
    const blob = new Blob([movimientosACsv(movs)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `movimientos-${nombrePeriodo.toLowerCase().replace(/\s+/g, '-')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const entradas = fin.cobrado + fin.propinas
  const salidas = fin.compras + fin.gastos

  return (
    <div className="space-y-4">
      {/* Cifra principal */}
      <Card className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="flex items-center gap-2 text-sm text-stone-500">
              <Wallet className="size-4 text-brand-600" /> Dinero que te quedó · {nombrePeriodo}
            </p>
            <p className="mt-1 text-4xl font-semibold tracking-tight text-stone-900 tabular-nums sm:text-5xl">{f.money(fin.flujo)}</p>
            <p className="mt-1 text-sm text-stone-500">Lo que entró menos lo que salió de tu bolsa.</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4 lg:text-right">
            <div>
              <dt className="text-stone-500">Cobros</dt>
              <dd className="font-medium text-stone-900 tabular-nums">+{f.money(fin.cobrado)}</dd>
            </div>
            <div>
              <dt className="text-stone-500">Propinas</dt>
              <dd className="font-medium text-stone-900 tabular-nums">+{f.money(fin.propinas)}</dd>
            </div>
            <div>
              <dt className="text-stone-500">Compras</dt>
              <dd className="font-medium text-stone-900 tabular-nums">−{f.money(fin.compras)}</dd>
            </div>
            <div>
              <dt className="text-stone-500">Otros gastos</dt>
              <dd className="font-medium text-stone-900 tabular-nums">−{f.money(fin.gastos)}</dd>
            </div>
          </dl>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Ventas entregadas" value={f.money(fin.ventas)} hint={`${fin.numPedidos} pedidos · ${f.num(fin.unidadesVendidas, 0)} piezas`} />
        <Stat
          label="Ganancia de lo vendido"
          value={f.money(fin.ganancia)}
          hint={fin.ventas > 0 ? `Margen ${f.pct(fin.margen)}` : 'Sin ventas en el periodo'}
        />
        <Stat label="Ticket promedio" value={f.money(fin.ticketPromedio)} hint="Por pedido entregado" />
        <Stat
          label="Por cobrar"
          value={<Link to="/pedidos?vista=cobrar" className="hover:underline">{f.money(porCobrar)}</Link>}
          hint="Saldo pendiente de todos los pedidos"
          tone={porCobrar > 0 ? 'warning' : 'neutral'}
        />
      </div>

      <p className="flex items-start gap-2 rounded-xl bg-brand-50/70 px-4 py-3 text-xs leading-relaxed text-stone-600">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-600" />
        <span>
          <strong className="text-stone-800">Ganancia</strong> = ventas − costo de lo vendido (insumos + tu mano de obra + indirectos,
          según el costeo de cada receta al guardar el pedido; el envío no cuenta). Como tu sueldo por hora ya está dentro del costo,
          esta ganancia es <em>extra</em>. <strong className="text-stone-800">Dinero que te quedó</strong> mira la caja: cobros y propinas
          que entraron contra compras y gastos que pagaste en el periodo.
        </span>
      </p>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Entradas y salidas" description={nombrePeriodo} />
          <CardBody>
            <GraficaFlujo serie={fin.serie} f={f} />
            <p className="mt-3 text-xs text-stone-500 tabular-nums">
              Total: entradas {f.money(entradas)} · salidas {f.money(salidas)}
            </p>
          </CardBody>
        </Card>

        <MetaCard finMes={finMes} config={config} f={f} onEditar={() => setMetas(true)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader title="Cómo te pagan" description="Cobros del periodo por método" />
          <CardBody>
            <BarraSegmentada
              f={f}
              partes={METODOS_PAGO.map((m, i) => ({
                clave: m.value,
                label: m.label,
                color: COLORES[i],
                monto: fin.porMetodo.find((x) => x.metodo === m.value)?.monto ?? 0,
              })).filter((p) => p.monto > 0)}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="En qué se va el dinero" description="Compras de insumos y gastos" />
          <CardBody>
            {fin.gastosPorCategoria.length === 0 ? (
              <p className="text-sm text-stone-500">Sin salidas registradas en este periodo.</p>
            ) : (
              <BarrasHorizontales
                f={f}
                filas={fin.gastosPorCategoria.map((g) => ({
                  clave: g.categoria,
                  label: g.categoria === 'compras' ? 'Compras de insumos' : etiquetaGasto(g.categoria),
                  monto: g.monto,
                }))}
              />
            )}
          </CardBody>
        </Card>

        <Card className="lg:col-span-2 xl:col-span-1">
          <CardHeader title="Mejores clientes" description="Por ventas entregadas" />
          <CardBody>
            {fin.clientes.length === 0 ? (
              <p className="text-sm text-stone-500">Sin ventas en este periodo.</p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {fin.clientes.slice(0, 6).map((c, i) => (
                  <li key={c.id}>
                    <Link to={`/clientes?cliente=${c.id}`} className="flex items-center gap-3 py-2 text-sm hover:text-brand-800">
                      <span className="w-4 text-xs text-stone-400 tabular-nums">{i + 1}</span>
                      <span className="flex-1 truncate text-stone-800">{c.nombre}</span>
                      <span className="text-xs text-stone-500">{c.pedidos} ped.</span>
                      <span className="w-24 text-right font-medium text-stone-900 tabular-nums">{f.money(c.ventas)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader title="Rentabilidad por producto" description="Pedidos entregados en el periodo (descuentos repartidos)" />
        {fin.productos.length === 0 ? (
          <EmptyState title="Sin ventas en este periodo" className="py-8" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-stone-50 text-xs text-stone-500">
                <tr>
                  <th className="px-5 py-2 text-left font-medium">Producto</th>
                  <th className="px-3 py-2 text-right font-medium">Piezas</th>
                  <th className="px-3 py-2 text-right font-medium">Ventas</th>
                  <th className="px-3 py-2 text-right font-medium">Costo</th>
                  <th className="px-3 py-2 text-right font-medium">Ganancia</th>
                  <th className="px-5 py-2 text-right font-medium">Margen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {fin.productos.map((p) => {
                  const margen = p.ventas > 0 ? (p.ganancia / p.ventas) * 100 : 0
                  return (
                    <tr key={p.clave}>
                      <td className="px-5 py-2 text-stone-800">{p.descripcion}</td>
                      <td className="px-3 py-2 text-right">{f.num(p.unidades, 1)}</td>
                      <td className="px-3 py-2 text-right">{f.money(p.ventas)}</td>
                      <td className="px-3 py-2 text-right text-stone-500">{p.costo > 0 ? f.money(p.costo) : '—'}</td>
                      <td className="px-3 py-2 text-right font-medium text-stone-900">{f.money(p.ganancia)}</td>
                      <td className="px-5 py-2 text-right">
                        {p.costo <= 0 ? (
                          <span className="text-xs text-stone-400">sin costo</span>
                        ) : (
                          <Badge tono={margen < 0 ? 'danger' : margen < 20 ? 'warning' : 'success'}>{f.pct(margen)}</Badge>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <CardHeader
          title="Movimientos de dinero"
          description={`${movs.length} movimientos · ${nombrePeriodo}`}
          action={
            <Button variant="outline" size="sm" onClick={exportar} disabled={movs.length === 0}>
              <Download /> CSV
            </Button>
          }
        />
        <div className="px-5 pb-3">
          <Segmented
            value={filtro}
            onChange={(v) => {
              setFiltro(v)
              setLimite(25)
            }}
            options={[
              { value: 'todos', label: 'Todos' },
              { value: 'entradas', label: 'Entradas' },
              { value: 'salidas', label: 'Salidas' },
            ]}
          />
        </div>
        {movs.length === 0 ? (
          <EmptyState title="Sin movimientos" className="py-8" />
        ) : (
          <ul className="divide-y divide-stone-100 border-t border-stone-100">
            {movs.slice(0, limite).map((m) => {
              const contenido = (
                <>
                  <span className="w-14 shrink-0 text-xs text-stone-500">{f.fechaCorta(aFecha(m.fecha).toISOString())}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-stone-800">{m.concepto}</p>
                    <p className="truncate text-xs text-stone-500">{m.detalle}</p>
                  </div>
                  <Badge tono={TIPOS_MOV[m.tipo].tono} className="hidden sm:inline-flex">
                    {TIPOS_MOV[m.tipo].label}
                  </Badge>
                  <span className="w-24 shrink-0 text-right text-sm font-medium text-stone-900 tabular-nums">
                    {m.monto > 0 ? '+' : '−'}
                    {f.money(Math.abs(m.monto))}
                  </span>
                </>
              )
              return (
                <li key={`${m.tipo}-${m.id}`}>
                  {m.pedidoId ? (
                    <Link to={`/pedidos?pedido=${m.pedidoId}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-brand-50/60">
                      {contenido}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 px-5 py-2.5">{contenido}</div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {movs.length > limite && (
          <div className="border-t border-stone-100 p-3 text-center">
            <Button variant="ghost" size="sm" onClick={() => setLimite(limite + 50)}>
              Ver más ({movs.length - limite})
            </Button>
          </div>
        )}
      </Card>

      {metas && <MetasModal config={config} onClose={() => setMetas(false)} />}
    </div>
  )
}

/** Meta mensual y punto de equilibrio (siempre sobre el mes en curso). */
function MetaCard({ finMes, config, f, onEditar }: { finMes: Finanzas; config: Configuracion; f: Formateadores; onEditar: () => void }) {
  const fijos = config.gastos_fijos_mensuales
  const meta = config.meta_ganancia_mensual
  const objetivo = fijos + meta
  const hoy = new Date()
  const diasMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate()
  const diasRestantes = diasMes - hoy.getDate() + 1
  const gananciaPieza = finMes.unidadesVendidas > 0 ? finMes.ganancia / finMes.unidadesVendidas : 0

  if (objetivo <= 0) {
    return (
      <Card>
        <CardHeader title="Meta del mes" icon={<Target className="size-5" />} />
        <CardBody>
          <p className="text-sm text-stone-600">
            Indica tus gastos fijos mensuales (luz, gas, renta, internet…) y cuánto quieres ganar extra al mes. Te diré cuánto llevas y
            cuántas piezas te faltan vender.
          </p>
          <Button className="mt-4" onClick={onEditar}>
            Definir meta
          </Button>
        </CardBody>
      </Card>
    )
  }

  const avance = Math.max(finMes.ganancia, 0)
  const pct = Math.min((avance / objetivo) * 100, 100)
  const falta = Math.max(objetivo - finMes.ganancia, 0)
  const piezasEquilibrio = gananciaPieza > 0 ? Math.ceil(fijos / gananciaPieza) : null
  const piezasFalta = gananciaPieza > 0 ? Math.ceil(falta / gananciaPieza) : null

  return (
    <Card>
      <CardHeader
        title="Meta del mes"
        description={`Gastos fijos ${f.money(fijos)} + meta ${f.money(meta)}`}
        icon={<Target className="size-5" />}
        action={
          <Button variant="ghost" size="sm" onClick={onEditar}>
            Ajustar
          </Button>
        }
      />
      <CardBody>
        <p className="text-sm text-stone-500">Ganancia este mes</p>
        <p className="text-2xl font-semibold text-stone-900 tabular-nums">
          {f.money(finMes.ganancia)} <span className="text-sm font-normal text-stone-500">de {f.money(objetivo)}</span>
        </p>
        <div
          className="mt-3 h-3 rounded-[4px] bg-stone-100"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={objetivo}
          aria-valuenow={avance}
          aria-label="Avance de la meta mensual"
        >
          <div className="h-3 rounded-[4px]" style={{ width: `${pct}%`, background: COLORES[0] }} />
        </div>
        <div className="relative mt-1 h-4 text-[11px] text-stone-500">
          {fijos > 0 && meta > 0 && (
            <span className="absolute -translate-x-1/2" style={{ left: `${(fijos / objetivo) * 100}%` }}>
              ▲ equilibrio
            </span>
          )}
        </div>
        <ul className="mt-3 space-y-2 text-sm text-stone-600">
          {falta <= 0 ? (
            <li className="font-medium text-emerald-700">¡Meta cumplida este mes!</li>
          ) : (
            <li>
              Te faltan <strong className="text-stone-900">{f.money(falta)}</strong>
              {piezasFalta !== null && (
                <>
                  {' '}
                  ≈ <strong className="text-stone-900">{f.num(piezasFalta, 0)} piezas</strong> ({f.num(piezasFalta / diasRestantes, 1)} por día)
                </>
              )}
              .
            </li>
          )}
          {piezasEquilibrio !== null && fijos > 0 && (
            <li>
              Punto de equilibrio: <strong className="text-stone-900">{f.num(piezasEquilibrio, 0)} piezas</strong> al mes para cubrir los
              fijos.
            </li>
          )}
          {gananciaPieza > 0 ? (
            <li className="text-xs text-stone-500">Calculado con tu ganancia promedio de {f.money(gananciaPieza)} por pieza este mes.</li>
          ) : (
            <li className="text-xs text-stone-500">Cuando entregues pedidos este mes calcularé cuántas piezas necesitas.</li>
          )}
        </ul>
      </CardBody>
    </Card>
  )
}
