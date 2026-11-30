-- Prenotazioni · 6 · fasce orarie + "pista per conto tuo" o "corso"
-- Da lanciare una volta, tutto insieme, nel SQL Editor dopo 05-stato-pista.sql.
-- ⚠️ Lancialo PRIMA di pubblicare il nuovo sito: la pagina Prenota e l'admin usano queste colonne.
-- Ogni riga di "giornate" diventa una fascia oraria con i suoi posti:
-- più fasce nello stesso giorno = più righe con la stessa data e orari diversi.
-- Senza orari (vuoti) la giornata vale "tutto il giorno", come prima.

alter table giornate add column if not exists ora_inizio time;
alter table giornate add column if not exists ora_fine time;
alter table giornate drop constraint if exists giornate_fascia_check;
alter table giornate add constraint giornate_fascia_check check (
  (ora_inizio is null and ora_fine is null)
  or (ora_inizio is not null and ora_fine is not null and ora_fine > ora_inizio)
);

-- cosa si può prenotare in quella fascia: entrambi, solo pista o solo corso
alter table giornate add column if not exists tipo text not null default 'entrambi';
alter table giornate drop constraint if exists giornate_tipo_check;
alter table giornate add constraint giornate_tipo_check check (tipo in ('entrambi','pista','corso'));

-- cosa ha scelto chi prenota: la pista per conto suo o il corso
alter table prenotazioni add column if not exists tipo text not null default 'pista';
alter table prenotazioni drop constraint if exists prenotazioni_tipo_check;
alter table prenotazioni add constraint prenotazioni_tipo_check check (tipo in ('pista','corso'));

-- il calendario pubblico riceve anche gli orari della fascia e il tipo
drop function if exists disponibilita();
create function disponibilita()
returns table (id uuid, data date, titolo text, prezzo_cent int, posti_liberi int,
               chiusa boolean, motivo_chiusura text, ora_inizio time, ora_fine time, tipo text)
language sql security definer set search_path = public as $$
  select g.id, g.data, g.titolo, g.prezzo_cent,
    case when g.attiva then
      g.posti_totali - coalesce(sum(p.posti) filter (
        where p.stato in ('pagata','confermata')
           or (p.stato = 'in_attesa' and p.scade_il > now())), 0)::int
    else 0 end,
    not g.attiva,
    case when g.attiva then null else g.motivo_chiusura end,
    g.ora_inizio, g.ora_fine, g.tipo
  from giornate g
  left join prenotazioni p on p.giornata_id = g.id
  where g.data >= current_date
    and (g.attiva or coalesce(trim(g.motivo_chiusura), '') <> '')
  group by g.id
  order by g.data, g.ora_inizio nulls first;
$$;
grant execute on function disponibilita() to anon, authenticated;

-- salvataggio della prenotazione: ora riceve anche il tipo (pista / corso)
drop function if exists prenota_posti(uuid, text, text, text, int);
create or replace function prenota_posti(
  p_giornata uuid, p_nome text, p_email text, p_telefono text, p_posti int, p_tipo text default 'pista'
) returns json
language plpgsql security definer set search_path = public as $$
declare
  g giornate;
  occupati int;
  nuovo uuid;
begin
  select * into g from giornate
   where giornate.id = p_giornata and attiva and giornate.data >= current_date
   for update;
  if not found then raise exception 'giornata_non_trovata'; end if;

  if length(trim(p_nome)) < 3 or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'
     or length(regexp_replace(p_telefono, '\D', '', 'g')) < 8 then
    raise exception 'dati_non_validi';
  end if;

  if p_tipo not in ('pista','corso') or (g.tipo <> 'entrambi' and g.tipo <> p_tipo) then
    raise exception 'tipo_non_disponibile';
  end if;

  select coalesce(sum(p.posti), 0) into occupati from prenotazioni p
   where p.giornata_id = g.id
     and (p.stato in ('pagata','confermata')
          or (p.stato = 'in_attesa' and p.scade_il > now()));

  if p_posti < 1 or p_posti > g.posti_totali - occupati then
    raise exception 'posti_esauriti';
  end if;

  insert into prenotazioni (giornata_id, nome, email, telefono, posti, stato, tipo)
  values (g.id, left(trim(p_nome), 80), left(trim(p_email), 120),
          left(trim(p_telefono), 20), p_posti, 'confermata', p_tipo)
  returning prenotazioni.id into nuovo;

  return json_build_object('id', nuovo);
end $$;
grant execute on function prenota_posti(uuid, text, text, text, int, text) to anon, authenticated;
