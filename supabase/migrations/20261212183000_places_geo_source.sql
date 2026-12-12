-- Where a place's map spot came from: 'osm' (OpenStreetMap, exact) or 'ai' (the AI's guess, not found on OSM).
-- Null means not checked against OpenStreetMap yet; the geocode function checks each place once.
alter table public.places_geo add column if not exists source text check (source is null or source in ('osm', 'ai'));
