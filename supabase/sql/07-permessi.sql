-- Prenotazioni · 7 · permessi delle tabelle per il sito
-- Da lanciare una volta, tutto insieme, nel SQL Editor dopo 06-fasce-orarie-e-tipo.sql.
-- Nei progetti Supabase nuovi le tabelle create da SQL non hanno più i permessi
-- automatici per il sito: senza questo file l'admin non riesce a leggere né salvare
-- ("Non sono riuscito a salvarla"). Chi vede cosa lo decidono comunque le policy RLS.

grant select, insert, update, delete on giornate, prenotazioni to authenticated;
grant select on giornate to anon;
grant all on giornate, prenotazioni, amministratori, stato_pista to service_role;
