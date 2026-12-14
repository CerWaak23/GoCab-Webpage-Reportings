-- Fleet cambió el export de despedidos (dic 2026): "driver-offboardings", una fila
-- por despido, sin RUT, teléfono, activación, Balance ni garantía, pero con motivo,
-- coordinador y modelo del auto.
--
-- aplicar_despedidos ya no pisa con vacío lo que el export no trae: si un dato
-- viene null se deja el que estaba guardado.

alter table public.despedidos
  add column if not exists motivo text,       -- Termination reason
  add column if not exists coordinador text,  -- Manager
  add column if not exists modelo text;       -- Vehicle model

create or replace function public.aplicar_despedidos(p_datos jsonb, p_carga_id uuid)
returns jsonb
language plpgsql
set search_path to 'public'
as $function$
declare
  v_nuevos int;
  v_total int;
begin
  -- El mismo candado que aplicar_carga: una carga a la vez
  perform pg_advisory_xact_lock(hashtext('aplicar_carga'));
  if exists (select 1 from cargas where id = p_carga_id and aplicada) then
    raise exception using message = 'YA_APLICADA';
  end if;

  select count(*) into v_nuevos
  from jsonb_array_elements(p_datos) f
  where not exists (select 1 from despedidos d where d.clave = f->>'clave');

  insert into despedidos (clave, rut, nombre, nombre_fleet, telefono, activacion, despido,
                          balance, garantia, comentario, motivo, coordinador, modelo,
                          carga_id, actualizado)
  select f->>'clave',
         coalesce(f->>'rut', d.rut),
         f->>'nombre',
         coalesce(f->>'nombreFleet', d.nombre_fleet),
         coalesce(f->>'telefono', d.telefono),
         coalesce((f->>'activacion')::date, d.activacion),
         coalesce((f->>'despido')::date, d.despido),
         coalesce((f->>'balance')::int, d.balance, 0),
         coalesce((f->>'garantia')::int, d.garantia, 0),
         coalesce(f->>'comentario', d.comentario),
         coalesce(f->>'motivo', d.motivo),
         coalesce(f->>'coordinador', d.coordinador),
         coalesce(f->>'modelo', d.modelo),
         p_carga_id, now()
  from jsonb_array_elements(p_datos) f
  left join despedidos d on d.clave = f->>'clave'
  where coalesce(f->>'clave', '') <> ''
  on conflict (clave) do update set
    rut = excluded.rut, nombre = excluded.nombre, nombre_fleet = excluded.nombre_fleet,
    telefono = excluded.telefono, activacion = excluded.activacion, despido = excluded.despido,
    balance = excluded.balance, garantia = excluded.garantia, comentario = excluded.comentario,
    motivo = excluded.motivo, coordinador = excluded.coordinador, modelo = excluded.modelo,
    carga_id = excluded.carga_id, actualizado = now();
  get diagnostics v_total = row_count;

  update cargas set aplicada = true where id = p_carga_id;
  return jsonb_build_object('tipo', 'despedidos', 'filas_nuevas', v_nuevos, 'filas_actualizadas', v_total - v_nuevos);
end $function$;
