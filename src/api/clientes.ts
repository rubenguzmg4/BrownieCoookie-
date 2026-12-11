import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Cliente } from '@/types/db'

export function useClientes() {
  return useQuery({
    queryKey: ['clientes'],
    queryFn: async () => {
      const { data, error } = await supabase.from('clientes').select('*').order('nombre')
      if (error) throw error
      return (data ?? []) as Cliente[]
    },
  })
}

export interface ClienteInput {
  id?: string
  nombre: string
  telefono: string | null
  notas: string | null
  cumpleanos: string | null
}

export function useGuardarCliente() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...campos }: ClienteInput) => {
      if (id) {
        const { error } = await supabase.from('clientes').update(campos).eq('id', id)
        if (error) throw error
        return id
      }
      const { data, error } = await supabase.from('clientes').insert(campos).select('id').single()
      if (error) throw error
      return data.id as string
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['clientes'] })
      qc.invalidateQueries({ queryKey: ['pedidos'] })
    },
  })
}

export function useEliminarCliente() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('clientes').delete().eq('id', id)
      if (error) {
        if (error.code === '23503') throw new Error('No se puede eliminar: el cliente tiene pedidos registrados.')
        throw error
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['clientes'] }),
  })
}
