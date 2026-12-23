-- El export de conductores también dice qué auto tiene cada uno (columna
-- Vehicles) y se sube mucho más seguido que el de vehículos. Hasta ahora solo
-- vehicles movía las asignaciones, y la Maestra quedaba días con el conductor
-- anterior. Estado, encargado y ficha del auto siguen viniendo de vehicles.
create or replace function public.asignar_desde_drivers(p_ids uuid[], p_carga_id uuid, p_hoy date)
returns jsonb language plpgsql set search_path to 'public' as $fn$
declare
  x record;
  v_previa uuid;
  v_abiertas int := 0;
  v_cerradas int := 0;
  v_corregidas int := 0;
  v_reemplazos int := 0;
  v_completo boolean;
begin
  -- Quien no viene en el archivo ya no tiene auto, pero solo si el archivo trae a
  -- casi toda la flota: un export filtrado no puede dejar los autos sin conductor.
  select count(*) filter (where conductor_id = any(p_ids)) >= 0.8 * count(*)
    into v_completo from asignaciones where hasta is null;

  for x in
    with vig as (
      select id, patente, conductor_id, desde, carga_id from asignaciones where hasta is null
    ), pide as (
      -- La fecha de despido no quita el auto: Fleet la deja puesta en quien volvió.
      -- Si dos conductores traen el mismo auto, se queda el que ya lo tenía; si no, el más nuevo
      select distinct on (au.patente) au.patente, c.id as conductor
      from conductores c
      cross join unnest(c.patentes_fleet) as p(patente)
      join autos au on au.patente = p.patente
      left join vig on vig.patente = au.patente
      where c.id = any(p_ids)
      order by au.patente, (vig.conductor_id is not distinct from c.id) desc, (c.baja is null) desc, c.activacion desc nulls last, c.id
    )
    select coalesce(pide.patente, vig.patente) as patente, pide.conductor,
           vig.id as vigente, vig.desde, vig.carga_id
    from pide full join vig on vig.patente = pide.patente
    where pide.conductor is distinct from vig.conductor_id
      and (pide.conductor is not null or vig.conductor_id = any(p_ids) or v_completo)
  loop
    -- Mismo criterio que vehicles: cambiar algo abierto hoy por otra carga es una
    -- corrección del mismo día, no un traspaso.
    if x.vigente is not null and x.conductor is not null and x.desde = p_hoy
       and x.carga_id is distinct from p_carga_id then
      select id into v_previa from asignaciones
        where patente = x.patente and hasta = p_hoy and conductor_id = x.conductor
        order by creado desc limit 1;
      if found then
        delete from asignaciones where id = x.vigente;
        update asignaciones set hasta = null where id = v_previa;
      else
        update asignaciones set conductor_id = x.conductor, carga_id = p_carga_id where id = x.vigente;
      end if;
      v_corregidas := v_corregidas + 1;
      continue;
    end if;
    if x.vigente is not null then
      update asignaciones set hasta = p_hoy where id = x.vigente;
      v_cerradas := v_cerradas + 1;
    end if;
    if x.conductor is not null then
      insert into asignaciones (patente, conductor_id, desde, origen, carga_id)
      values (x.patente, x.conductor, p_hoy, 'fleet', p_carga_id);
      v_abiertas := v_abiertas + 1;
    end if;
  end loop;

  -- Auto de reemplazo, igual que en vehicles (ver aplicar_carga)
  update asignaciones a set reemplazo = true, reemplaza_patente = r.patente
  from (
    select n.id, coalesce(
      (select o.patente from asignaciones o join autos au on au.patente = o.patente
        where o.conductor_id = n.conductor_id and o.id <> n.id and o.hasta = p_hoy
          and au.estado_fleet = 'maintenance'
        order by o.creado desc limit 1),
      (select o.patente from asignaciones o
        where o.conductor_id = n.conductor_id and o.id <> n.id and o.hasta is null
          and not o.reemplazo and o.carga_id is distinct from p_carga_id
        order by o.desde limit 1)
    ) as patente
    from asignaciones n
    where n.carga_id = p_carga_id and n.hasta is null and n.origen = 'fleet' and not n.reemplazo
  ) r
  where a.id = r.id and r.patente is not null;
  get diagnostics v_reemplazos = row_count;

  return jsonb_build_object('asignaciones_abiertas', v_abiertas, 'asignaciones_cerradas', v_cerradas,
                            'corregidas_mismo_dia', v_corregidas, 'reemplazos', v_reemplazos);
end $fn$;

revoke all on function public.asignar_desde_drivers(uuid[], uuid, date) from public, anon, authenticated;
grant execute on function public.asignar_desde_drivers(uuid[], uuid, date) to service_role;

-- aplicar_carga (0008) solo gana este paso después de guardar los conductores.
-- Se inserta sobre la función vigente en vez de copiar sus 280 líneas; si el
-- punto de inserción no está exactamente una vez, la migración falla entera.
do $mig$
declare
  v_def text := pg_get_functiondef('public.aplicar_carga(text,jsonb,uuid,date,boolean)'::regprocedure);
  v_ancla constant text := '  -- La modalidad es del contrato del conductor';
begin
  if position('asignar_desde_drivers' in v_def) > 0 then return; end if;
  if array_length(string_to_array(v_def, v_ancla), 1) <> 2 then
    raise exception 'aplicar_carga cambió: revisar dónde va asignar_desde_drivers';
  end if;
  execute replace(v_def, v_ancla, $paso$  -- Qué auto tiene cada conductor (0027). now() es el de esta transacción, así
  -- que son los conductores que acaba de guardar este archivo.
  if p_tipo = 'drivers' then
    r := r || asignar_desde_drivers(array(select id from conductores where actualizado = now()), p_carga_id, p_hoy);
  end if;

$paso$ || v_ancla);
end $mig$;
