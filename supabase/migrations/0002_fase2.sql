-- =====================================================================
-- BrownieCookie · Fase 2: clientes, pedidos, pagos (anticipos/abonos), propinas
-- Requiere 0001_fase1.sql. Ejecutar completo en Supabase > SQL Editor.
-- =====================================================================

-- ---------- Configuración: prefijo telefónico para WhatsApp ----------
alter table public.configuracion add column if not exists prefijo_telefono text not null default '';

-- ---------- Clientes ----------
create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) > 0),
  telefono text,
  notas text,          -- alergias, preferencias, cómo los conociste…
  cumpleanos date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists clientes_user_idx on public.clientes (user_id);
drop trigger if exists trg_clientes_updated on public.clientes;
create trigger trg_clientes_updated before update on public.clientes
  for each row execute function public.set_updated_at();

-- ---------- Pedidos ----------
-- Estado de ENTREGA (aquí) y estado de PAGO (derivado de la tabla pagos) son independientes:
-- un pedido puede estar "entregado" y seguir "por cobrar".
create table if not exists public.pedidos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  numero bigint generated always as identity,
  cliente_id uuid references public.clientes (id) on delete restrict,
  fecha_entrega timestamptz not null,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'en_preparacion', 'listo', 'entregado', 'cancelado')),
  modalidad text not null default 'recoge' check (modalidad in ('recoge', 'envio')),
  direccion text,
  descuento numeric(12, 2) not null default 0 check (descuento >= 0),
  costo_envio numeric(12, 2) not null default 0 check (costo_envio >= 0),
  propina numeric(12, 2) not null default 0 check (propina >= 0), -- no forma parte del total a cobrar
  notas text,
  stock_descontado boolean not null default false,
  entregado_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pedidos_user_fecha_idx on public.pedidos (user_id, fecha_entrega);
create index if not exists pedidos_cliente_idx on public.pedidos (cliente_id);
drop trigger if exists trg_pedidos_updated on public.pedidos;
create trigger trg_pedidos_updated before update on public.pedidos
  for each row execute function public.set_updated_at();

create table if not exists public.pedido_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pedido_id uuid not null references public.pedidos (id) on delete cascade,
  receta_id uuid references public.recetas (id) on delete set null, -- null = producto libre
  descripcion text not null,
  cantidad numeric(10, 2) not null check (cantidad > 0),
  precio_unitario numeric(12, 2) not null default 0 check (precio_unitario >= 0),
  costo_unitario numeric(12, 4), -- costo estimado al momento del pedido (para finanzas)
  orden integer not null default 0
);
create index if not exists pedido_items_pedido_idx on public.pedido_items (pedido_id);

create table if not exists public.pagos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pedido_id uuid not null references public.pedidos (id) on delete cascade,
  monto numeric(12, 2) not null check (monto > 0),
  tipo text not null default 'abono' check (tipo in ('anticipo', 'abono', 'liquidacion')),
  metodo text not null default 'efectivo' check (metodo in ('efectivo', 'transferencia', 'tarjeta', 'otro')),
  fecha timestamptz not null default now(),
  nota text
);
create index if not exists pagos_pedido_idx on public.pagos (pedido_id);
create index if not exists pagos_user_fecha_idx on public.pagos (user_id, fecha desc);

-- Producciones hechas para un pedido (para poder revertirlas)
alter table public.producciones add column if not exists pedido_id uuid references public.pedidos (id) on delete set null;

-- ---------- RLS ----------
alter table public.clientes enable row level security;
alter table public.pedidos enable row level security;
alter table public.pedido_items enable row level security;
alter table public.pagos enable row level security;

drop policy if exists "propietario" on public.clientes;
create policy "propietario" on public.clientes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "propietario" on public.pedidos;
create policy "propietario" on public.pedidos for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "propietario" on public.pedido_items;
create policy "propietario" on public.pedido_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "propietario" on public.pagos;
create policy "propietario" on public.pagos for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- registrar_produccion: ahora acepta pedido opcional ----------
drop function if exists public.registrar_produccion(uuid, numeric, text);
create or replace function public.registrar_produccion(
  p_receta_id uuid, p_lotes numeric, p_nota text default null, p_pedido_id uuid default null)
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

  insert into producciones (receta_id, receta_nombre, lotes, unidades, costo_insumos, nota, pedido_id)
  values (p_receta_id, v_receta.nombre, p_lotes, v_receta.rendimiento * p_lotes, round(v_costo, 2), p_nota, p_pedido_id)
  returning id into v_id;

  insert into movimientos_insumo (insumo_id, tipo, cantidad, produccion_id, nota)
  select ri.insumo_id, 'produccion', -(sum(ri.cantidad) * p_lotes), v_id,
         'Producción: ' || v_receta.nombre || coalesce(' · ' || p_nota, '')
  from receta_items ri
  where ri.receta_id = p_receta_id
  group by ri.insumo_id;

  return v_id;
end $$;

-- ---------- RPC: guardar pedido + productos (+ cliente nuevo, + anticipo) ----------
create or replace function public.guardar_pedido(p_pedido jsonb, p_items jsonb, p_anticipo jsonb default null)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid := nullif(p_pedido ->> 'id', '')::uuid;
  v_cliente uuid := nullif(p_pedido ->> 'cliente_id', '')::uuid;
  v_nombre text := nullif(trim(p_pedido ->> 'cliente_nombre'), '');
  v_tel text := nullif(trim(p_pedido ->> 'cliente_telefono'), '');
begin
  if v_cliente is null and v_nombre is not null then
    insert into clientes (nombre, telefono) values (v_nombre, v_tel) returning id into v_cliente;
  elsif v_cliente is not null and v_tel is not null then
    update clientes set telefono = v_tel where id = v_cliente and coalesce(telefono, '') <> v_tel;
  end if;

  if v_id is null then
    insert into pedidos (cliente_id, fecha_entrega, estado, modalidad, direccion, descuento, costo_envio, propina, notas)
    values (
      v_cliente,
      (p_pedido ->> 'fecha_entrega')::timestamptz,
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
      fecha_entrega = (p_pedido ->> 'fecha_entrega')::timestamptz,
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

  insert into pedido_items (pedido_id, receta_id, descripcion, cantidad, precio_unitario, costo_unitario, orden)
  select v_id,
         nullif(x ->> 'receta_id', '')::uuid,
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

-- ---------- RPC: descontar insumos de un pedido (producción por cada receta) ----------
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
    select pi.receta_id, sum(pi.cantidad) as cant, re.rendimiento
    from pedido_items pi join recetas re on re.id = pi.receta_id
    where pi.pedido_id = p_pedido_id
    group by pi.receta_id, re.rendimiento
  loop
    perform registrar_produccion(r.receta_id, r.cant / r.rendimiento, 'Pedido de ' || v_cliente, p_pedido_id);
    v_n := v_n + 1;
  end loop;

  update pedidos set stock_descontado = true where id = p_pedido_id;
  return v_n;
end $$;

-- ---------- RPC: revertir el descuento de insumos de un pedido ----------
create or replace function public.revertir_produccion_pedido(p_pedido_id uuid)
returns void language plpgsql security invoker set search_path = public as $$
begin
  delete from producciones where pedido_id = p_pedido_id; -- cascada: borra movimientos y devuelve stock
  update pedidos set stock_descontado = false where id = p_pedido_id;
end $$;

revoke execute on function public.registrar_produccion(uuid, numeric, text, uuid) from public, anon;
revoke execute on function public.guardar_pedido(jsonb, jsonb, jsonb) from public, anon;
revoke execute on function public.producir_pedido(uuid) from public, anon;
revoke execute on function public.revertir_produccion_pedido(uuid) from public, anon;
grant execute on function public.registrar_produccion(uuid, numeric, text, uuid) to authenticated;
grant execute on function public.guardar_pedido(jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.producir_pedido(uuid) to authenticated;
grant execute on function public.revertir_produccion_pedido(uuid) to authenticated;
