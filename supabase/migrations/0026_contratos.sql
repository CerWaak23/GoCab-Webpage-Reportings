-- Contratos de conductores nuevos (dic-2026). Onboarding (Paula) arma el
-- contrato Flexi-Rental o Drive-to-Own a mano o desde una planilla, y GoBills
-- guarda al conductor y cada contrato generado para volver a bajarlo.
--
-- Quién entra: gerencia y los usuarios con hace_contratos = true.

alter table public.usuarios add column if not exists hace_contratos boolean not null default false;

-- Conductores que entran a GoCab. No es la tabla `conductores`, que viene del
-- export de Fleet: estos todavía no están en Fleet cuando se firma el contrato.
create table if not exists public.onboarding_conductores (
  rut text primary key,                    -- 12.345.678-K, ya validado
  tratamiento text,
  nombre text not null,
  nacionalidad text,
  estado_civil text,
  profesion text,
  telefono text,
  correo text,
  direccion text,
  comuna text,
  creado timestamptz not null default now(),
  creado_por citext,
  actualizado timestamptz not null default now(),
  actualizado_por citext
);

create table if not exists public.contratos (
  id bigint generated always as identity primary key,
  rut text not null references public.onboarding_conductores (rut) on update cascade,
  plan text not null check (plan in ('flexi', 'dto')),
  patente text,
  fecha_contrato date,
  entrada jsonb not null,                  -- { plan, campos, acta }: con esto se vuelve a generar igual
  config jsonb not null,                   -- datos de GoCab usados (representante, contactos, banco)
  lote text,                               -- carga masiva a la que pertenece, si vino de una planilla
  creado timestamptz not null default now(),
  creado_por citext not null
);
create index if not exists contratos_rut on public.contratos (rut);
create index if not exists contratos_creado on public.contratos (creado desc);

alter table public.onboarding_conductores enable row level security;
alter table public.contratos enable row level security;

grant select, insert, update on public.onboarding_conductores to service_role;
grant select, insert on public.contratos to service_role;
grant usage, select on all sequences in schema public to service_role;
revoke all on public.onboarding_conductores from anon, authenticated;
revoke all on public.contratos from anon, authenticated;

-- Paula arma los contratos
update public.usuarios set hace_contratos = true where email = 'paula.flores@gocab.io';
