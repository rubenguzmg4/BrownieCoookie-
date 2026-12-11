import { useMemo } from 'react'
import { useConfig } from '@/api/config'
import { crearFormateadores } from '@/lib/format'

/** Formateadores (moneda, cantidades, fechas) según la moneda configurada. */
export function useFormat() {
  const { config } = useConfig()
  return useMemo(() => crearFormateadores(config.moneda), [config.moneda])
}
