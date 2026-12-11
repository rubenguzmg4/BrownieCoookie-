-- 0005 · Permisos explícitos para el rol "authenticated"
-- Los proyectos nuevos de Supabase pueden NO dar permisos automáticos sobre las tablas del esquema
-- public (error 42501 "permission denied"). Esto los concede al usuario con sesión iniciada.
-- La seguridad la siguen dando las policies RLS "propietario" (cada quien ve solo sus filas).
-- Al rol "anon" (sin sesión) NO se le da nada. Es seguro ejecutarlo más de una vez.

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Tablas que se creen en el futuro también quedan con permisos.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant usage, select on sequences to authenticated;
