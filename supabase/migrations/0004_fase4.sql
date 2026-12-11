-- =====================================================================
-- BrownieCookie · Fase 4: fotos de recetas, caducidad, combos/cajas y avisos push
-- Requiere 0001–0003. Ejecutar completo en Supabase > SQL Editor.
-- =====================================================================

-- ---------- Fotos de recetas (Supabase Storage, bucket privado) ----------
alter table public.recetas add column if not exists foto_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Cada usuario solo ve y escribe dentro de su carpeta: fotos/<user_id>/...
drop policy if exists "fotos propias: ver" on storage.objects;
create policy "fotos propias: ver" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "fotos propias: subir" on storage.objects;
create policy "fotos propias: subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "fotos propias: cambiar" on storage.objects;
create policy "fotos propias: cambiar" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "fotos propias: borrar" on storage.objects;
create policy "fotos propias: borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------- Caducidad (simple, por compra) ----------
alter table public.movimientos_insumo add column if not exists caduca date;
create index if not exists movimientos_caduca_idx on public.movimientos_insumo (user_id, caduca)
  where caduca is not null;
alter table public.configuracion add column if not exists dias_aviso_caducidad integer not null default 7
  check (dias_aviso_caducidad between 0 and 90);

-- Consumos de empaques de un combo quedan ligados al pedido para poder revertirlos.
alter table public.movimientos_insumo add column if not exists pedido_id uuid
  references public.pedidos (id) on delete set null;

-- ---------- Combos y cajas ----------
create table if not exists public.combos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) > 0),
  descripcion text,
  precio_venta numeric(12, 2) check (precio_venta >= 0), -- null = usar precio sugerido
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, nombre)
);
drop trigger if exists trg_combos_updated on public.combos;
create trigger trg_combos_updated before update on public.combos
  for each row execute function public.set_updated_at();

create table if not exists public.combo_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  combo_id uuid not null references public.combos (id) on delete cascade,
  receta_id uuid references public.recetas (id) on delete restrict,
  insumo_id uuid references public.insumos (id) on delete restrict, -- caja, listón, tarjeta…
  cantidad numeric(12, 3) not null check (cantidad > 0),
  orden integer not null default 0,
  check (num_nonnulls(receta_id, insumo_id) = 1)
);
create index if not exists combo_items_combo_idx on public.combo_items (combo_id);

alter table public.combos enable row level security;
alter table public.combo_items enable row level security;
drop policy if exists "propietario" on public.combos;
create policy "propietario" on public.combos for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "propietario" on public.combo_items;
create policy "propietario" on public.combo_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

alter table public.pedido_items add column if not exists combo_id uuid
  references public.combos (id) on delete set null;

-- RPC: crear/actualizar combo + reemplazar sus productos (atómico)
create or replace function public.guardar_combo(p_combo jsonb, p_items jsonb)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid := nullif(p_combo ->> 'id', '')::uuid;
begin
  if v_id is null then
    insert into combos (nombre, descripcion, precio_venta, activo)
    values (trim(p_combo ->> 'nombre'), nullif(p_combo ->> 'descripcion', ''),
            nullif(p_combo ->> 'precio_venta', '')::numeric, coalesce((p_combo ->> 'activo')::boolean, true))
    returning id into v_id;
  else
    update combos set
      nombre = trim(p_combo ->> 'nombre'),
      descripcion = nullif(p_combo ->> 'descripcion', ''),
      precio_venta = nullif(p_combo ->> 'precio_venta', '')::numeric,
      activo = coalesce((p_combo ->> 'activo')::boolean, true)
    where id = v_id;
    if not found then
      raise exception 'Combo no encontrado';
    end if;
    delete from combo_items where combo_id = v_id;
  end if;

  insert into combo_items (combo_id, receta_id, insumo_id, cantidad, orden)
  select v_id, nullif(x ->> 'receta_id', '')::uuid, nullif(x ->> 'insumo_id', '')::uuid,
         (x ->> 'cantidad')::numeric, (t.ord - 1)::integer
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t (x, ord);

  return v_id;
end $$;

-- guardar_pedido: ahora guarda combo_id y reinicia el recordatorio si cambia la fecha
create or replace function public.guardar_pedido(p_pedido jsonb, p_items jsonb, p_anticipo jsonb default null)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid := nullif(p_pedido ->> 'id', '')::uuid;
  v_cliente uuid := nullif(p_pedido ->> 'cliente_id', '')::uuid;
  v_nombre text := nullif(trim(p_pedido ->> 'cliente_nombre'), '');
  v_tel text := nullif(trim(p_pedido ->> 'cliente_telefono'), '');
  v_fecha timestamptz := (p_pedido ->> 'fecha_entrega')::timestamptz;
begin
  if v_cliente is null and v_nombre is not null then
    insert into clientes (nombre, telefono) values (v_nombre, v_tel) returning id into v_cliente;
  elsif v_cliente is not null and v_tel is not null then
    update clientes set telefono = v_tel where id = v_cliente and coalesce(telefono, '') <> v_tel;
  end if;

  if v_id is null then
    insert into pedidos (cliente_id, fecha_entrega, estado, modalidad, direccion, descuento, costo_envio, propina, notas)
    values (
      v_cliente, v_fecha,
      coalesce(nullif(p_pedido ->> 'estado', ''), 'pendiente'),
      coalesce(nullif(p_pedido ->> 'modalidad', ''), 'recoge'),
      nullif(p_pedido ->> 'direccion', ''),
      coalesce((p_pedido ->> 'descuento')::numeric, 0),
      coalesce((p_pedido ->> 'costo_envio')::numeric, 0),
      coalesce((p_pedido ->> 'propina')::numeric, 0),
      nullif(p_pedido ->> 'notas', '')
    )
    returning id into v_id;
  else
    update pedidos set
      cliente_id = v_cliente,
      recordatorio_enviado = recordatorio_enviado and fecha_entrega = v_fecha,
      fecha_entrega = v_fecha,
      modalidad = coalesce(nullif(p_pedido ->> 'modalidad', ''), 'recoge'),
      direccion = nullif(p_pedido ->> 'direccion', ''),
      descuento = coalesce((p_pedido ->> 'descuento')::numeric, 0),
      costo_envio = coalesce((p_pedido ->> 'costo_envio')::numeric, 0),
      propina = coalesce((p_pedido ->> 'propina')::numeric, 0),
      notas = nullif(p_pedido ->> 'notas', '')
    where id = v_id;
    if not found then
      raise exception 'Pedido no encontrado';
    end if;
    delete from pedido_items where pedido_id = v_id;
  end if;

  insert into pedido_items (pedido_id, receta_id, combo_id, descripcion, cantidad, precio_unitario, costo_unitario, orden)
  select v_id,
         nullif(x ->> 'receta_id', '')::uuid,
         nullif(x ->> 'combo_id', '')::uuid,
         trim(x ->> 'descripcion'),
         (x ->> 'cantidad')::numeric,
         coalesce((x ->> 'precio_unitario')::numeric, 0),
         nullif(x ->> 'costo_unitario', '')::numeric,
         (t.ord - 1)::integer
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t (x, ord);

  if p_anticipo is not null and coalesce((p_anticipo ->> 'monto')::numeric, 0) > 0 then
    insert into pagos (pedido_id, monto, tipo, metodo, nota)
    values (v_id, (p_anticipo ->> 'monto')::numeric,
            coalesce(nullif(p_anticipo ->> 'tipo', ''), 'anticipo'),
            coalesce(nullif(p_anticipo ->> 'metodo', ''), 'efectivo'),
            nullif(p_anticipo ->> 'nota', ''));
  end if;

  return v_id;
end $$;

-- producir_pedido: recetas directas + recetas dentro de combos; empaques de combos como "consumo"
create or replace function public.producir_pedido(p_pedido_id uuid)
returns integer language plpgsql security invoker set search_path = public as $$
declare
  r record;
  v_n integer := 0;
  v_desc boolean;
  v_cliente text;
begin
  select p.stock_descontado, coalesce(c.nombre, 'cliente') into v_desc, v_cliente
  from pedidos p left join clientes c on c.id = p.cliente_id
  where p.id = p_pedido_id;
  if not found then
    raise exception 'Pedido no encontrado';
  end if;
  if v_desc then
    raise exception 'Este pedido ya descontó sus insumos';
  end if;

  for r in
    select x.receta_id, sum(x.cant) as cant, re.rendimiento
    from (
      select pi.receta_id, pi.cantidad as cant
      from pedido_items pi
      where pi.pedido_id = p_pedido_id and pi.receta_id is not null and pi.combo_id is null
      union all
      select ci.receta_id, pi.cantidad * ci.cantidad
      from pedido_items pi join combo_items ci on ci.combo_id = pi.combo_id
      where pi.pedido_id = p_pedido_id and ci.receta_id is not null
    ) x
    join recetas re on re.id = x.receta_id
    group by x.receta_id, re.rendimiento
  loop
    perform registrar_produccion(r.receta_id, r.cant / r.rendimiento, 'Pedido de ' || v_cliente, p_pedido_id);
    v_n := v_n + 1;
  end loop;

  insert into movimientos_insumo (insumo_id, tipo, cantidad, nota, pedido_id)
  select ci.insumo_id, 'consumo', -sum(pi.cantidad * ci.cantidad), 'Empaque · pedido de ' || v_cliente, p_pedido_id
  from pedido_items pi join combo_items ci on ci.combo_id = pi.combo_id
  where pi.pedido_id = p_pedido_id and ci.insumo_id is not null
  group by ci.insumo_id;

  update pedidos set stock_descontado = true where id = p_pedido_id;
  return v_n;
end $$;

create or replace function public.revertir_produccion_pedido(p_pedido_id uuid)
returns void language plpgsql security invoker set search_path = public as $$
begin
  delete from producciones where pedido_id = p_pedido_id; -- cascada: borra movimientos y devuelve stock
  delete from movimientos_insumo where pedido_id = p_pedido_id and produccion_id is null; -- empaques
  update pedidos set stock_descontado = false where id = p_pedido_id;
end $$;

revoke execute on function public.guardar_combo(jsonb, jsonb) from public, anon;
grant execute on function public.guardar_combo(jsonb, jsonb) to authenticated;

-- ---------- Notificaciones push ----------
create table if not exists public.push_suscripciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  dispositivo text,
  created_at timestamptz not null default now()
);
alter table public.push_suscripciones enable row level security;
drop policy if exists "propietario" on public.push_suscripciones;
create policy "propietario" on public.push_suscripciones for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

alter table public.pedidos add column if not exists recordatorio_enviado boolean not null default false;

alter table public.configuracion add column if not exists zona_horaria text not null default 'America/Mexico_City';
alter table public.configuracion add column if not exists aviso_hora integer not null default 8
  check (aviso_hora between 0 and 23);
alter table public.configuracion add column if not exists avisos jsonb not null
  default '{"resumen": true, "recordatorio": true, "stock": true, "caducidad": true, "cobrar": true, "cumpleanos": true}'::jsonb;
alter table public.configuracion add column if not exists ultimo_resumen date;

-- Grants explícitos (por si el proyecto no los da por defecto a tablas nuevas)
grant select, insert, update, delete on public.combos, public.combo_items, public.push_suscripciones to authenticated;
