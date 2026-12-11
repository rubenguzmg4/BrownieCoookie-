-- =====================================================================
-- BrownieCookie · Fase 1: configuración, insumos, stock, recetas, producción
-- Ejecutar completo en Supabase > SQL Editor (una sola vez).
-- Todas las tablas usan Row Level Security: cada fila pertenece a user_id.
-- =====================================================================

-- ---------- Utilidad: updated_at automático ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- Configuración (una fila por usuario) ----------
create table if not exists public.configuracion (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nombre_negocio text not null default 'Mi negocio',
  moneda text not null default 'MXN',
  tarifa_hora numeric(12, 2) not null default 0 check (tarifa_hora >= 0),
  porcentaje_indirectos numeric(6, 2) not null default 10 check (porcentaje_indirectos >= 0),
  margen_objetivo numeric(6, 2) not null default 30 check (margen_objetivo >= 0),
  modo_margen text not null default 'markup' check (modo_margen in ('markup', 'margen')),
  updated_at timestamptz not null default now()
);

-- ---------- Insumos: ingredientes, especias, materiales, empaques, utensilios ----------
create table if not exists public.insumos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) > 0),
  categoria text not null default 'ingrediente'
    check (categoria in ('ingrediente', 'especia', 'material', 'empaque', 'utensilio')),
  unidad text not null default 'g' check (unidad in ('g', 'ml', 'pza')),
  -- Cómo se compra: p. ej. 1000 g por 35.00  ->  costo_unitario = 0.035 por g
  presentacion_cantidad numeric(14, 3) not null default 1 check (presentacion_cantidad > 0),
  presentacion_precio numeric(14, 2) not null default 0 check (presentacion_precio >= 0),
  costo_unitario numeric generated always as (presentacion_precio / presentacion_cantidad) stored,
  stock_actual numeric(14, 3) not null default 0,
  stock_minimo numeric(14, 3) not null default 0 check (stock_minimo >= 0),
  proveedor text,
  notas text,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists insumos_nombre_unico on public.insumos (user_id, lower(nombre));
create index if not exists insumos_user_idx on public.insumos (user_id);
drop trigger if exists trg_insumos_updated on public.insumos;
create trigger trg_insumos_updated before update on public.insumos
  for each row execute function public.set_updated_at();

-- ---------- Recetas ----------
create table if not exists public.recetas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) > 0),
  categoria text not null default 'General',
  descripcion text,
  rendimiento numeric(10, 2) not null default 1 check (rendimiento > 0),
  unidad_rendimiento text not null default 'piezas',
  tiempo_min integer not null default 0 check (tiempo_min >= 0), -- trabajo activo (mano de obra)
  pasos text,
  notas text,
  precio_venta numeric(12, 2) check (precio_venta >= 0),       -- precio manual por unidad (opcional)
  margen_objetivo numeric(6, 2) check (margen_objetivo >= 0),  -- sobrescribe el de configuración
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists recetas_nombre_unico on public.recetas (user_id, lower(nombre));
create index if not exists recetas_user_idx on public.recetas (user_id);
drop trigger if exists trg_recetas_updated on public.recetas;
create trigger trg_recetas_updated before update on public.recetas
  for each row execute function public.set_updated_at();

create table if not exists public.receta_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  receta_id uuid not null references public.recetas (id) on delete cascade,
  insumo_id uuid not null references public.insumos (id) on delete restrict,
  cantidad numeric(14, 3) not null check (cantidad > 0), -- en la unidad base del insumo
  orden integer not null default 0
);
create index if not exists receta_items_receta_idx on public.receta_items (receta_id);
create index if not exists receta_items_insumo_idx on public.receta_items (insumo_id);

-- ---------- Producciones (lotes horneados; descuentan stock) ----------
create table if not exists public.producciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  receta_id uuid references public.recetas (id) on delete set null,
  receta_nombre text not null,
  lotes numeric(10, 2) not null check (lotes > 0),
  unidades numeric(12, 2) not null,
  costo_insumos numeric(14, 2) not null default 0,
  nota text,
  fecha timestamptz not null default now()
);
create index if not exists producciones_user_fecha_idx on public.producciones (user_id, fecha desc);

-- ---------- Movimientos de inventario ----------
-- cantidad con signo: positiva = entra (compra/ajuste+), negativa = sale (consumo/producción/merma)
create table if not exists public.movimientos_insumo (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  insumo_id uuid not null references public.insumos (id) on delete cascade,
  tipo text not null check (tipo in ('compra', 'consumo', 'produccion', 'merma', 'ajuste')),
  cantidad numeric(14, 3) not null check (cantidad <> 0),
  costo_total numeric(14, 2) check (costo_total >= 0),
  produccion_id uuid references public.producciones (id) on delete cascade,
  nota text,
  fecha timestamptz not null default now()
);
create index if not exists movimientos_insumo_idx on public.movimientos_insumo (insumo_id, fecha desc);
create index if not exists movimientos_user_fecha_idx on public.movimientos_insumo (user_id, fecha desc);

-- El stock se mantiene solo: insertar suma, borrar (deshacer) revierte.
create or replace function public.aplicar_movimiento()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update insumos set stock_actual = stock_actual + new.cantidad where id = new.insumo_id;
  elsif tg_op = 'DELETE' then
    update insumos set stock_actual = stock_actual - old.cantidad where id = old.insumo_id;
  end if;
  return null;
end $$;
drop trigger if exists trg_aplicar_movimiento on public.movimientos_insumo;
create trigger trg_aplicar_movimiento after insert or delete on public.movimientos_insumo
  for each row execute function public.aplicar_movimiento();

-- ---------- RPC: guardar receta + ingredientes en una sola transacción ----------
create or replace function public.guardar_receta(p_receta jsonb, p_items jsonb)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid := nullif(p_receta ->> 'id', '')::uuid;
begin
  if v_id is null then
    insert into recetas (nombre, categoria, descripcion, rendimiento, unidad_rendimiento, tiempo_min,
                         pasos, notas, precio_venta, margen_objetivo)
    values (
      trim(p_receta ->> 'nombre'),
      coalesce(nullif(trim(p_receta ->> 'categoria'), ''), 'General'),
      nullif(p_receta ->> 'descripcion', ''),
      (p_receta ->> 'rendimiento')::numeric,
      coalesce(nullif(p_receta ->> 'unidad_rendimiento', ''), 'piezas'),
      coalesce((p_receta ->> 'tiempo_min')::integer, 0),
      nullif(p_receta ->> 'pasos', ''),
      nullif(p_receta ->> 'notas', ''),
      nullif(p_receta ->> 'precio_venta', '')::numeric,
      nullif(p_receta ->> 'margen_objetivo', '')::numeric
    )
    returning id into v_id;
  else
    update recetas set
      nombre = trim(p_receta ->> 'nombre'),
      categoria = coalesce(nullif(trim(p_receta ->> 'categoria'), ''), 'General'),
      descripcion = nullif(p_receta ->> 'descripcion', ''),
      rendimiento = (p_receta ->> 'rendimiento')::numeric,
      unidad_rendimiento = coalesce(nullif(p_receta ->> 'unidad_rendimiento', ''), 'piezas'),
      tiempo_min = coalesce((p_receta ->> 'tiempo_min')::integer, 0),
      pasos = nullif(p_receta ->> 'pasos', ''),
      notas = nullif(p_receta ->> 'notas', ''),
      precio_venta = nullif(p_receta ->> 'precio_venta', '')::numeric,
      margen_objetivo = nullif(p_receta ->> 'margen_objetivo', '')::numeric
    where id = v_id;
    if not found then
      raise exception 'Receta no encontrada';
    end if;
    delete from receta_items where receta_id = v_id;
  end if;

  insert into receta_items (receta_id, insumo_id, cantidad, orden)
  select v_id, (x ->> 'insumo_id')::uuid, (x ->> 'cantidad')::numeric, (t.ord - 1)::integer
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t (x, ord);

  return v_id;
end $$;

-- ---------- RPC: registrar producción (descuenta insumos de la receta) ----------
create or replace function public.registrar_produccion(p_receta_id uuid, p_lotes numeric, p_nota text default null)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_receta recetas%rowtype;
  v_costo numeric;
  v_id uuid;
begin
  if p_lotes is null or p_lotes <= 0 then
    raise exception 'La cantidad de lotes debe ser mayor a cero';
  end if;
  select * into v_receta from recetas where id = p_receta_id;
  if not found then
    raise exception 'Receta no encontrada';
  end if;

  select coalesce(sum(ri.cantidad * i.costo_unitario), 0) * p_lotes into v_costo
  from receta_items ri join insumos i on i.id = ri.insumo_id
  where ri.receta_id = p_receta_id;

  insert into producciones (receta_id, receta_nombre, lotes, unidades, costo_insumos, nota)
  values (p_receta_id, v_receta.nombre, p_lotes, v_receta.rendimiento * p_lotes, round(v_costo, 2), p_nota)
  returning id into v_id;

  insert into movimientos_insumo (insumo_id, tipo, cantidad, produccion_id, nota)
  select ri.insumo_id, 'produccion', -(sum(ri.cantidad) * p_lotes), v_id, 'Producción: ' || v_receta.nombre
  from receta_items ri
  where ri.receta_id = p_receta_id
  group by ri.insumo_id;

  return v_id;
end $$;

-- ---------- Row Level Security ----------
alter table public.configuracion enable row level security;
alter table public.insumos enable row level security;
alter table public.recetas enable row level security;
alter table public.receta_items enable row level security;
alter table public.producciones enable row level security;
alter table public.movimientos_insumo enable row level security;

drop policy if exists "propietario" on public.configuracion;
create policy "propietario" on public.configuracion for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "propietario" on public.insumos;
create policy "propietario" on public.insumos for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "propietario" on public.recetas;
create policy "propietario" on public.recetas for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "propietario" on public.receta_items;
create policy "propietario" on public.receta_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "propietario" on public.producciones;
create policy "propietario" on public.producciones for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "propietario" on public.movimientos_insumo;
create policy "propietario" on public.movimientos_insumo for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke execute on function public.guardar_receta(jsonb, jsonb) from public, anon;
revoke execute on function public.registrar_produccion(uuid, numeric, text) from public, anon;
grant execute on function public.guardar_receta(jsonb, jsonb) to authenticated;
grant execute on function public.registrar_produccion(uuid, numeric, text) to authenticated;
