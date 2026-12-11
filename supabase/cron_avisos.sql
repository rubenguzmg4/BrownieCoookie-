-- =====================================================================
-- BrownieCookie · Programar los avisos push (ejecutar UNA vez, DESPUÉS de desplegar la Edge Function)
-- NO es una migración: reemplaza los dos valores marcados con <<…>> antes de ejecutarlo en SQL Editor.
--   <<URL_DEL_PROYECTO>>  → https://TU-PROYECTO.supabase.co  (Project Settings → API)
--   <<CRON_SECRET>>       → el mismo texto largo que guardaste como secreto CRON_SECRET de la función
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Guardar los datos en Vault (cifrados) en lugar de dejarlos en el texto del job.
select vault.create_secret('<<URL_DEL_PROYECTO>>', 'brownie_project_url');
select vault.create_secret('<<CRON_SECRET>>', 'brownie_cron_secret');

-- Cada hora en punto: recordatorios de entregas próximas + resumen diario a la hora que elegiste.
select cron.schedule(
  'brownie-enviar-avisos',
  '0 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'brownie_project_url') || '/functions/v1/enviar-avisos',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'brownie_cron_secret')
    ),
    body := '{"modo":"cron"}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- Útil:
--   select * from cron.job;                                   -- ver el job
--   select * from cron.job_run_details order by start_time desc limit 10;
--   select * from net._http_response order by created desc limit 10;   -- respuestas de la función
--   select cron.unschedule('brownie-enviar-avisos');           -- quitarlo
