-- Despedido solo en GoBills: Fleet lo sigue teniendo activo (por ejemplo, retiene
-- el auto y se le sigue cobrando la renta), pero para GoBills ya no es de ningún
-- coordinador. Sin esta marca, el siguiente export de conductores que lo trae
-- activo lo haría pasar por "cambio de auto" y volvería a la flota.
alter table public.despedidos
  add column if not exists solo_gobills boolean not null default false;
