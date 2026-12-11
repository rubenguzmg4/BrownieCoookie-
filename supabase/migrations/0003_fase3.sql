-- =====================================================================
-- BrownieCookie · Fase 3: finanzas (gastos, precio de mercado, metas)
-- Requiere 0001 y 0002. Ejecutar completo en Supabase > SQL Editor.
-- =====================================================================

-- ---------- Gastos que NO son compras de insumos del inventario ----------
-- (Las compras de insumos ya se registran como movimientos "compra" con su costo.)
create table if not exists public.gastos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  fecha date not null default current_date,
  categoria text not null default 'otro'
    check (categoria in ('servicios', 'transporte', 'equipo', 'publicidad', 'renta', 'sueldos',
                         'comisiones', 'insumos_varios', 'otro')),
  descripcion text not null check (length(trim(descripcion)) > 0),
  monto numeric(12, 2) not null check (monto > 0),
  metodo text not null default 'efectivo' check (metodo in ('efectivo', 'transferencia', 'tarjeta', 'otro')),
  fijo boolean not null default false, -- gasto fijo mensual (renta, internet…) para el punto de equilibrio
  nota text,
  created_at timestamptz not null default now()
);
create index if not exists gastos_user_fecha_idx on public.gastos (user_id, fecha desc);

alter table public.gastos enable row level security;
drop policy if exists "propietario" on public.gastos;
create policy "propietario" on public.gastos for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- Precio de referencia del mercado por receta ----------
alter table public.recetas add column if not exists precio_mercado numeric(12, 2) check (precio_mercado >= 0);

-- ---------- Metas y gastos fijos estimados ----------
alter table public.configuracion add column if not exists gastos_fijos_mensuales numeric(12, 2) not null default 0
  check (gastos_fijos_mensuales >= 0);
alter table public.configuracion add column if not exists meta_ganancia_mensual numeric(12, 2) not null default 0
  check (meta_ganancia_mensual >= 0);
