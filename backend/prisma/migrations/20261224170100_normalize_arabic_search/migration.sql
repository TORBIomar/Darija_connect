-- La question est normalisee avant la recherche (DarijaProcessorService.normalizeArabic),
-- mais l'index gardait le texte brut : « الإعفاء » n'y etait jamais retrouve.
-- Memes regles ici : sans voyelles ni kashida, hamzas, ya et variantes de kaf unifiees.
CREATE OR REPLACE FUNCTION normalize_search_text(input text)
RETURNS text AS $$
  SELECT translate(
    regexp_replace(coalesce(input, ''), '[\u064B-\u065F\u0670\u0640]', '', 'g'),
    U&'\0623\0625\0622\0671\0649\0763\06AD\06AF\06A4\067E',
    U&'\0627\0627\0627\0627\064A\0643\0643\0643\0641\0628'
  );
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION update_chunk_search_vector()
RETURNS trigger AS $$
BEGIN
  NEW."searchVector" := to_tsvector('simple', normalize_search_text(NEW.content));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Reindexe les passages deja importes (declenche trg_chunk_search_vector).
UPDATE "DocumentChunk" SET content = content;
