import { useState } from 'react'
import { Table2, BarChart3 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Formateadores } from '@/lib/format'
import type { Bucket } from '@/lib/finanzas'
import { cn } from '@/lib/utils'

/** Paleta categórica validada (orden fijo, nunca ciclado). */
export const COLORES = ['#257de0', '#f47230', '#00b894', '#f2a600'] as const
const COLOR_INGRESOS = COLORES[0]
const COLOR_EGRESOS = COLORES[1]

function maxRedondo(v: number) {
  if (v <= 0) return 100
  const pot = 10 ** Math.floor(Math.log10(v))
  for (const m of [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * pot >= v) return m * pot
  return 10 * pot
}

function Swatch({ color }: { color: string }) {
  return <span className="inline-block size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
}

/** Columnas agrupadas: entradas vs salidas de dinero por periodo. */
export function GraficaFlujo({ serie, f }: { serie: Bucket[]; f: Formateadores }) {
  const [tabla, setTabla] = useState(false)
  const [activo, setActivo] = useState<number | null>(null)
  const max = maxRedondo(Math.max(...serie.map((b) => Math.max(b.ingresos, b.egresos)), 0))
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max)
  const cadaN = Math.ceil(serie.length / 8)
  const b = activo !== null ? serie[activo] : null

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-4 text-xs text-stone-600" aria-label="Leyenda">
          <span className="inline-flex items-center gap-1.5">
            <Swatch color={COLOR_INGRESOS} /> Entradas (cobros + propinas)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Swatch color={COLOR_EGRESOS} /> Salidas (compras + gastos)
          </span>
        </div>
        <Button variant="ghost" size="sm" onClick={() => setTabla(!tabla)}>
          {tabla ? <BarChart3 /> : <Table2 />} {tabla ? 'Ver gráfica' : 'Ver tabla'}
        </Button>
      </div>

      {tabla ? (
        <div className="max-h-72 overflow-auto rounded-xl border border-stone-200">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-stone-50 text-xs text-stone-500">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Periodo</th>
                <th className="px-3 py-2 text-right font-medium">Entradas</th>
                <th className="px-3 py-2 text-right font-medium">Salidas</th>
                <th className="px-3 py-2 text-right font-medium">Neto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {serie.map((x) => (
                <tr key={x.clave}>
                  <td className="px-3 py-1.5 text-stone-700">{x.etiqueta}</td>
                  <td className="px-3 py-1.5 text-right">{f.money(x.ingresos)}</td>
                  <td className="px-3 py-1.5 text-right">{f.money(x.egresos)}</td>
                  <td className="px-3 py-1.5 text-right font-medium">{f.money(x.ingresos - x.egresos)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative pt-2" onMouseLeave={() => setActivo(null)}>
          <div className="flex">
            {/* Eje Y */}
            <div className="relative h-52 w-14 shrink-0">
              {ticks.map((t, i) => (
                <span
                  key={i}
                  className="absolute right-2 -translate-y-1/2 text-[11px] text-stone-500 tabular-nums"
                  style={{ bottom: `${(i / 4) * 100}%` }}
                >
                  {f.moneyCorto(t)}
                </span>
              ))}
            </div>
            {/* Área de trazado */}
            <div className="relative h-52 flex-1">
              {ticks.map((_, i) => (
                <div
                  key={i}
                  className="absolute inset-x-0 h-px"
                  style={{ bottom: `${(i / 4) * 100}%`, background: i === 0 ? '#c2c2c2' : '#e7e7e7' }}
                />
              ))}
              <div className="absolute inset-0 flex">
                {serie.map((x, i) => (
                  <button
                    key={x.clave}
                    type="button"
                    onMouseEnter={() => setActivo(i)}
                    onFocus={() => setActivo(i)}
                    onClick={() => setActivo(i)}
                    aria-label={`${x.etiqueta}: entradas ${f.money(x.ingresos)}, salidas ${f.money(x.egresos)}`}
                    className={cn(
                      'flex h-full min-w-0 flex-1 cursor-default justify-center outline-none',
                      activo === i && 'bg-stone-900/[0.04]',
                    )}
                  >
                    <span className="flex h-full w-[72%] max-w-[50px] items-end justify-center gap-[2px]">
                      {[
                        { v: x.ingresos, c: COLOR_INGRESOS },
                        { v: x.egresos, c: COLOR_EGRESOS },
                      ].map((barra, j) => (
                        <span
                          key={j}
                          className="block min-w-0 flex-1 rounded-t-[4px]"
                          style={{
                            height: barra.v > 0 ? `max(2px, ${(barra.v / max) * 100}%)` : 0,
                            background: barra.c,
                          }}
                        />
                      ))}
                    </span>
                  </button>
                ))}
              </div>
              {b && activo !== null && (
                <div
                  className="pointer-events-none absolute top-1 z-10 w-48 rounded-xl border border-stone-200 bg-white p-3 text-xs shadow-lg"
                  style={{
                    left: `${((activo + 0.5) / serie.length) * 100}%`,
                    transform: `translateX(${activo / serie.length > 0.6 ? '-105%' : '5%'})`,
                  }}
                >
                  <p className="mb-1.5 font-semibold text-stone-900">{b.etiqueta}</p>
                  <p className="flex items-center justify-between gap-2 text-stone-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Swatch color={COLOR_INGRESOS} /> Entradas
                    </span>
                    <span className="font-medium text-stone-900 tabular-nums">{f.money(b.ingresos)}</span>
                  </p>
                  <p className="mt-1 flex items-center justify-between gap-2 text-stone-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Swatch color={COLOR_EGRESOS} /> Salidas
                    </span>
                    <span className="font-medium text-stone-900 tabular-nums">{f.money(b.egresos)}</span>
                  </p>
                  <p className="mt-1.5 flex justify-between border-t border-stone-100 pt-1.5 text-stone-600">
                    Neto <span className="font-semibold text-stone-900 tabular-nums">{f.money(b.ingresos - b.egresos)}</span>
                  </p>
                </div>
              )}
            </div>
          </div>
          {/* Eje X */}
          <div className="ml-14 flex pt-1.5">
            {serie.map((x, i) => (
              <span key={x.clave} className="flex-1 truncate text-center text-[11px] text-stone-500">
                {i % cadaN === 0 ? x.etiqueta : ''}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** Barra segmentada (partes de un todo) con leyenda-tabla. */
export function BarraSegmentada({
  partes,
  f,
}: {
  partes: { clave: string; label: string; monto: number; color: string }[]
  f: Formateadores
}) {
  const total = partes.reduce((s, p) => s + p.monto, 0)
  if (total <= 0) return <p className="text-sm text-stone-500">Sin cobros en este periodo.</p>
  return (
    <div>
      <div className="flex h-7 gap-[2px] overflow-hidden rounded-[4px]" role="img" aria-label="Distribución por método de pago">
        {partes.map((p) => (
          <span
            key={p.clave}
            title={`${p.label}: ${f.money(p.monto)}`}
            style={{ width: `${(p.monto / total) * 100}%`, background: p.color }}
          />
        ))}
      </div>
      <table className="mt-3 w-full text-sm">
        <tbody className="tabular-nums">
          {partes.map((p) => (
            <tr key={p.clave}>
              <td className="py-1">
                <span className="inline-flex items-center gap-2 text-stone-700">
                  <Swatch color={p.color} /> {p.label}
                </span>
              </td>
              <td className="py-1 text-right font-medium text-stone-900">{f.money(p.monto)}</td>
              <td className="w-16 py-1 text-right text-stone-500">{f.pct((p.monto / total) * 100)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Barras horizontales de una sola serie con etiqueta y valor. */
export function BarrasHorizontales({
  filas,
  f,
}: {
  filas: { clave: string; label: string; monto: number; detalle?: string }[]
  f: Formateadores
}) {
  const max = Math.max(...filas.map((x) => x.monto), 0)
  return (
    <ul className="space-y-2.5">
      {filas.map((x) => (
        <li key={x.clave}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate text-stone-700">{x.label}</span>
            <span className="shrink-0 font-medium text-stone-900 tabular-nums">
              {f.money(x.monto)}
              {x.detalle && <span className="ml-1.5 text-xs font-normal text-stone-500">{x.detalle}</span>}
            </span>
          </div>
          <div className="h-2 rounded-[4px] bg-stone-100">
            <div
              className="h-2 rounded-[4px]"
              style={{ width: `${max > 0 ? Math.max((x.monto / max) * 100, 1) : 0}%`, background: COLORES[0] }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
