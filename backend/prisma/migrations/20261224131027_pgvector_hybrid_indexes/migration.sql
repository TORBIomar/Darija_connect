-- Index vectoriel HNSW (cosine) : ajuster vector(1536) si vous changez EMBEDDING_DIMENSION
CREATE INDEX IF NOT EXISTS idx_chunk_embedding_hnsw
  ON "DocumentChunk"
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- Index Full-Text GIN multilingue (configuration 'simple' compatible FR / AR / Darija / Arabizi)
CREATE INDEX IF NOT EXISTS idx_chunk_search_gin
  ON "DocumentChunk"
  USING gin ("searchVector");

-- Mise à jour automatique de searchVector lors de chaque insertion/modification de chunk
CREATE OR REPLACE FUNCTION update_chunk_search_vector()
RETURNS trigger AS $$
BEGIN
  NEW."searchVector" := to_tsvector('simple', coalesce(NEW.content, ''));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_chunk_search_vector ON "DocumentChunk";
CREATE TRIGGER trg_chunk_search_vector
  BEFORE INSERT OR UPDATE OF content ON "DocumentChunk"
  FOR EACH ROW
  EXECUTE FUNCTION update_chunk_search_vector();