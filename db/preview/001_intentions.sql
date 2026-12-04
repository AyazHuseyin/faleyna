-- Yalnızca yerel geliştirme ve CI için örnek içerik.
BEGIN;
CREATE SCHEMA IF NOT EXISTS preview;
CREATE TABLE IF NOT EXISTS preview.intentions (
    id integer PRIMARY KEY,
    message text NOT NULL CHECK (length(trim(message)) > 0),
    enabled boolean NOT NULL DEFAULT true
);
INSERT INTO preview.intentions (id, message) VALUES
    (1, 'Bugün kendime acele etmeden bir fincan kahve içecek zaman ayıracağım.'),
    (2, 'Bugün merak ettiğim bir şeyi birine soracağım.')
ON CONFLICT (id) DO NOTHING;
COMMIT;
