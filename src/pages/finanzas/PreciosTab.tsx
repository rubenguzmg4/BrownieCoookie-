import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Calculator, ChefHat } from 'lucide-react'
import { toast } from 'sonner'
import { useActualizarPrecioMercado, useActualizarPrecioReceta } from '@/api/recetas'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/feedback'
import { Field, NumberInput, Segmented, Select } from '@/components/ui/form'
import type { Tono } from '@/lib/catalogos'
import { costearReceta, precioDesdeCosto, type Costeo } from '@/lib/costeo'
import type { Formateadores } from '@/lib/format'
import { redondearPrecio, type Redondeo } from '@/lib/finanzas'
import { cn, numToInput, parseNum } from '@/lib/utils'
import type { Configuracion, Insumo, ModoMargen, Receta } from '@/types/db'

function estadoPrecio(c: Costeo, mercado: number | null): { label: string; tono: Tono } {
  if (c.costoUnitario <= 0) return { label: 'Sin costo', tono: 'neutral' }
  if (c.precioVenta < c.costoUnitario) return { label: 'Pierdes', tono: 'danger' }
  const objetivo = precioDesdeCosto(c.costoUnitario, c.margenObjetivo, c.modo)
  if (c.precioVenta < objetivo * 0.98) return { label: 'Bajo tu meta', tono: 'warning' }
  if (mercado && c.precioVenta > mercado * 1.15) return { label: 'Sobre mercado', tono: 'info' }
  return { label: 'Bien', tono: 'success' }
}

export function PreciosTab({
  recetas,
  insumos,
  config,
  f,
}: {
  recetas: Receta[]
  insumos: Insumo[]
  config: Configuracion
  f: Formateadores
}) {
  const insumosPorId = useMemo(() => new Map(insumos.map((i) => [i.id, i])), [insumos])
  const activas = useMemo(() => recetas.filter((r) => r.activo).sort((a, b) => a.nombre.localeCompare(b.nombre)), [recetas])
  const costeos = useMemo(
    () => new Map(activas.map((r) => [r.id, costearReceta(r, r.receta_items, insumosPorId, config)])),
    [activas, insumosPorId, config],
  )
  const [sel, setSel] = useState<string>('')
  const seleccionada = activas.find((r) => r.id === sel) ?? null

  return (
    <div className="grid gap-4 xl:grid-cols-5">
      <Card className="overflow-hidden xl:col-span-3">
        <CardHeader
          title="Tus precios"
          description={`Meta: ${config.modo_margen === 'markup' ? 'ganar' : 'margen de'} ${f.pct(config.margen_objetivo)} ${config.modo_margen === 'markup' ? 'sobre el costo' : 'del precio'} · costo incluye mano de obra e indirectos`}
          icon={<ChefHat className="size-5" />}
        />
        {activas.length === 0 ? (
          <EmptyState title="Aún no tienes recetas" description="Crea recetas para ver su costo y precio sugerido." className="py-8" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-stone-50 text-xs text-stone-500">
                <tr>
                  <th className="px-5 py-2 text-left font-medium">Producto</th>
                  <th className="px-3 py-2 text-right font-medium">Costo / u</th>
                  <th className="px-3 py-2 text-right font-medium">Sugerido</th>
                  <th className="px-3 py-2 text-right font-medium">Tu precio</th>
                  <th className="px-3 py-2 text-right font-medium">Mercado</th>
                  <th className="px-3 py-2 text-right font-medium">Margen</th>
                  <th className="px-5 py-2 text-right font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {activas.map((r) => {
                  const c = costeos.get(r.id)!
                  const e = estadoPrecio(c, r.precio_mercado)
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSel(r.id)}
                      className={cn('cursor-pointer transition-colors hover:bg-brand-50/60', sel === r.id && 'bg-brand-50')}
                    >
                      <td className="px-5 py-2">
                        <p className="font-medium text-stone-800">{r.nombre}</p>
                        <p className="text-xs text-stone-500">por {r.unidad_rendimiento}</p>
                      </td>
                      <td className="px-3 py-2 text-right text-stone-600">{f.money(c.costoUnitario)}</td>
                      <td className="px-3 py-2 text-right text-stone-600">{f.money(c.precioSugerido)}</td>
                      <td className="px-3 py-2 text-right font-medium text-stone-900">
                        {f.money(c.precioVenta)}
                        {!c.precioEsManual && <span className="block text-[11px] font-normal text-stone-400">auto</span>}
                      </td>
                      <td className="px-3 py-2 text-right" onClick={(ev) => ev.stopPropagation()}>
                        <MercadoInput receta={r} />
                      </td>
                      <td className="px-3 py-2 text-right text-stone-600">{f.pct(c.margenReal)}</td>
                      <td className="px-5 py-2 text-right">
                        <Badge tono={e.tono}>{e.label}</Badge>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="border-t border-stone-100 px-5 py-3 text-xs text-stone-500">
          Toca un producto para abrirlo en la calculadora. “Mercado” es lo que cobra la competencia por unidad (opcional).
        </p>
      </Card>

      <Card className="xl:col-span-2">
        <CardHeader title="Calculadora de precio" icon={<Calculator className="size-5" />} />
        <CardBody className="space-y-4">
          <Field label="Producto" htmlFor="calc-receta">
            <Select id="calc-receta" value={sel} onChange={(e) => setSel(e.target.value)}>
              <option value="">— Costo manual —</option>
              {activas.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nombre}
                </option>
              ))}
            </Select>
          </Field>
          <Calculadora
            key={sel || 'manual'}
            receta={seleccionada}
            costeo={seleccionada ? costeos.get(seleccionada.id)! : null}
            config={config}
            f={f}
          />
        </CardBody>
      </Card>
    </div>
  )
}

function MercadoInput({ receta }: { receta: Receta }) {
  const actualizar = useActualizarPrecioMercado()
  const [valor, setValor] = useState(receta.precio_mercado !== null ? numToInput(receta.precio_mercado, 2) : '')
  const guardar = () => {
    const n = valor.trim() === '' ? null : parseNum(valor)
    if (n !== null && n < 0) return
    if (n === receta.precio_mercado) return
    actualizar.mutate({ id: receta.id, precio_mercado: n })
  }
  return (
    <NumberInput
      aria-label={`Precio de mercado de ${receta.nombre}`}
      placeholder="—"
      value={valor}
      onChange={(e) => setValor(e.target.value)}
      onBlur={guardar}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      className="ml-auto h-8 w-24 text-right"
    />
  )
}

type ModoCalc = 'costo' | 'mercado' | 'ganancia'

function Calculadora({
  receta,
  costeo,
  config,
  f,
}: {
  receta: Receta | null
  costeo: Costeo | null
  config: Configuracion
  f: Formateadores
}) {
  const aplicar = useActualizarPrecioReceta()
  const [modo, setModo] = useState<ModoCalc>(receta?.precio_mercado ? 'mercado' : 'costo')
  const [costoTxt, setCostoTxt] = useState(costeo ? numToInput(costeo.costoUnitario, 2) : '')
  const [pctTxt, setPctTxt] = useState(numToInput(costeo?.margenObjetivo ?? config.margen_objetivo, 2))
  const [tipo, setTipo] = useState<ModoMargen>(config.modo_margen)
  const [mercadoTxt, setMercadoTxt] = useState(receta?.precio_mercado ? numToInput(receta.precio_mercado, 2) : '')
  const [ajusteTxt, setAjusteTxt] = useState('0')
  const [gananciaTxt, setGananciaTxt] = useState('')
  const [redondeo, setRedondeo] = useState<Redondeo>('1')

  const costo = parseNum(costoTxt) ?? 0
  const mercado = parseNum(mercadoTxt)
  let base = 0
  if (modo === 'costo') base = precioDesdeCosto(costo, parseNum(pctTxt) ?? 0, tipo)
  else if (modo === 'mercado') base = (mercado ?? 0) * (1 + (parseNum(ajusteTxt) ?? 0) / 100)
  else base = costo + (parseNum(gananciaTxt) ?? 0)
  const precio = base > 0 ? redondearPrecio(base, redondeo) : 0
  const ganancia = precio - costo
  const margen = precio > 0 ? (ganancia / precio) * 100 : 0
  const markup = costo > 0 ? (ganancia / costo) * 100 : 0
  const objetivoMes = config.gastos_fijos_mensuales + config.meta_ganancia_mensual

  return (
    <div className="space-y-4">
      <Field
        label="Costo por unidad"
        htmlFor="calc-costo"
        hint={
          costeo
            ? `Insumos ${f.money(costeo.costoInsumos / (costeo.unidades || 1))} + mano de obra ${f.money(costeo.manoObra / (costeo.unidades || 1))} + indirectos ${f.money(costeo.indirectos / (costeo.unidades || 1))}`
            : 'Escribe cuánto te cuesta hacer una pieza.'
        }
      >
        <NumberInput id="calc-costo" placeholder="0.00" value={costoTxt} onChange={(e) => setCostoTxt(e.target.value)} />
      </Field>

      <div className="space-y-1.5">
        <span className="block text-sm font-medium text-stone-700">Calcular</span>
        <Segmented
          value={modo}
          onChange={setModo}
          options={[
            { value: 'costo', label: 'Por costo' },
            { value: 'mercado', label: 'Por mercado' },
            { value: 'ganancia', label: 'Por ganancia' },
          ]}
        />
      </div>

      {modo === 'costo' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Porcentaje" htmlFor="calc-pct">
            <NumberInput id="calc-pct" value={pctTxt} onChange={(e) => setPctTxt(e.target.value)} />
          </Field>
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-stone-700">Sobre</span>
            <Segmented
              value={tipo}
              onChange={setTipo}
              options={[
                { value: 'markup', label: 'El costo' },
                { value: 'margen', label: 'El precio' },
              ]}
            />
          </div>
        </div>
      )}
      {modo === 'mercado' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Precio de la competencia" htmlFor="calc-mercado">
            <NumberInput id="calc-mercado" placeholder="0.00" value={mercadoTxt} onChange={(e) => setMercadoTxt(e.target.value)} />
          </Field>
          <Field label="Ajuste %" htmlFor="calc-ajuste" hint="Ej. −10 para quedar 10 % abajo">
            <NumberInput id="calc-ajuste" value={ajusteTxt} onChange={(e) => setAjusteTxt(e.target.value)} />
          </Field>
        </div>
      )}
      {modo === 'ganancia' && (
        <Field label="Quiero ganar por pieza" htmlFor="calc-gan">
          <NumberInput id="calc-gan" placeholder="0.00" value={gananciaTxt} onChange={(e) => setGananciaTxt(e.target.value)} />
        </Field>
      )}

      <div className="space-y-1.5">
        <span className="block text-sm font-medium text-stone-700">Redondear hacia arriba a</span>
        <Segmented
          value={redondeo}
          onChange={setRedondeo}
          options={[
            { value: 'no', label: 'No' },
            { value: '0.5', label: '0.50' },
            { value: '1', label: '1' },
            { value: '5', label: '5' },
            { value: '10', label: '10' },
          ]}
        />
      </div>

      <div className="rounded-2xl bg-brand-50 p-4">
        <p className="text-sm text-stone-600">Precio sugerido</p>
        <p className="text-3xl font-semibold tracking-tight text-stone-900 tabular-nums">{f.money(precio)}</p>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
          <div>
            <dt className="text-xs text-stone-500">Ganas / pieza</dt>
            <dd className={cn('font-medium tabular-nums', ganancia < 0 ? 'text-red-700' : 'text-stone-900')}>{f.money(ganancia)}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Sobre costo</dt>
            <dd className="font-medium text-stone-900 tabular-nums">{f.pct(markup)}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Del precio</dt>
            <dd className="font-medium text-stone-900 tabular-nums">{f.pct(margen)}</dd>
          </div>
        </dl>
        <ul className="mt-3 space-y-1 border-t border-brand-100 pt-3 text-xs text-stone-600">
          {receta && costeo && (
            <li>
              Por lote ({f.num(costeo.unidades, 1)} {receta.unidad_rendimiento}): vendes {f.money(precio * costeo.unidades)} y ganas{' '}
              {f.money(ganancia * costeo.unidades)}.
            </li>
          )}
          {costeo && <li>Precio actual: {f.money(costeo.precioVenta)}{costeo.precioEsManual ? '' : ' (automático)'}.</li>}
          {mercado && mercado > 0 && precio > 0 && (
            <li>
              Frente al mercado ({f.money(mercado)}): {precio >= mercado ? '+' : '−'}
              {f.pct(Math.abs((precio / mercado - 1) * 100))}.
            </li>
          )}
          {objetivoMes > 0 && ganancia > 0 && (
            <li>
              Solo con este producto, tu meta del mes ({f.money(objetivoMes)}) son {f.num(Math.ceil(objetivoMes / ganancia), 0)} piezas.
            </li>
          )}
        </ul>
      </div>

      {receta ? (
        <Button
          className="w-full"
          disabled={precio <= 0 || aplicar.isPending}
          onClick={() =>
            aplicar.mutate(
              { id: receta.id, precio_venta: precio },
              { onSuccess: () => toast.success(`${receta.nombre}: precio de venta ${f.money(precio)}`) },
            )
          }
        >
          Usar {f.money(precio)} como precio de venta
        </Button>
      ) : (
        <p className="text-xs text-stone-500">
          Elige un producto para guardar el precio, o ajústalo en <Link to="/recetas" className="text-brand-700 hover:underline">Recetas</Link>.
        </p>
      )}
    </div>
  )
}
