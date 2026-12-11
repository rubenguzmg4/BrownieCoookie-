import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { toNum } from '@/lib/utils'
import type { Configuracion, PreferenciasAvisos } from '@/types/db'

export const AVISOS_DEFAULT: PreferenciasAvisos = {
  resumen: true,
  recordatorio: true,
  stock: true,
  caducidad: true,
  cobrar: true,
  cumpleanos: true,
}

export const DEFAULT_CONFIG: Configuracion = {
  nombre_negocio: 'Mi negocio',
  moneda: 'MXN',
  tarifa_hora: 0,
  porcentaje_indirectos: 10,
  margen_objetivo: 30,
  modo_margen: 'markup',
  prefijo_telefono: '',
  gastos_fijos_mensuales: 0,
  meta_ganancia_mensual: 0,
  dias_aviso_caducidad: 7,
  zona_horaria: 'America/Mexico_City',
  aviso_hora: 8,
  avisos: AVISOS_DEFAULT,
}

export function useConfig() {
  const q = useQuery({
    queryKey: ['config'],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Configuracion> => {
      // select('*') para tolerar columnas de migraciones que aún no se hayan ejecutado.
      const { data, error } = await supabase.from('configuracion').select('*').maybeSingle()
      if (error) throw error
      if (!data) return DEFAULT_CONFIG
      return {
        nombre_negocio: data.nombre_negocio,
        moneda: data.moneda,
        tarifa_hora: toNum(data.tarifa_hora),
        porcentaje_indirectos: toNum(data.porcentaje_indirectos),
        margen_objetivo: toNum(data.margen_objetivo),
        modo_margen: data.modo_margen === 'margen' ? 'margen' : 'markup',
        prefijo_telefono: data.prefijo_telefono ?? '',
        gastos_fijos_mensuales: toNum(data.gastos_fijos_mensuales ?? 0),
        meta_ganancia_mensual: toNum(data.meta_ganancia_mensual ?? 0),
        dias_aviso_caducidad: data.dias_aviso_caducidad ?? 7,
        zona_horaria: data.zona_horaria ?? DEFAULT_CONFIG.zona_horaria,
        aviso_hora: data.aviso_hora ?? 8,
        avisos: { ...AVISOS_DEFAULT, ...(data.avisos ?? {}) },
      }
    },
  })
  return { config: q.data ?? DEFAULT_CONFIG, isLoading: q.isLoading }
}

export function useGuardarConfig() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (cambios: Partial<Configuracion>) => {
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) throw new Error('Sesión expirada, vuelve a ingresar.')
      const { error } = await supabase
        .from('configuracion')
        .upsert({ user_id: auth.user.id, ...cambios }, { onConflict: 'user_id' })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['config'] }),
  })
}
