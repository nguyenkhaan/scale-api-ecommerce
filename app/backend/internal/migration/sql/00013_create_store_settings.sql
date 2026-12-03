-- +goose Up
DROP TABLE IF EXISTS store_settings;
CREATE TABLE store_settings (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 200),
    description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 5000),
    logo_url text NOT NULL DEFAULT '' CHECK (char_length(logo_url) <= 2048),
    contact text NOT NULL DEFAULT '' CHECK (char_length(contact) <= 2000),
    timezone text NOT NULL DEFAULT 'Asia/Ho_Chi_Minh' CHECK (char_length(timezone) BETWEEN 1 AND 100),
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE IF EXISTS categories
    ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT ''
    CHECK (char_length(description) <= 5000);

-- +goose Down
ALTER TABLE categories DROP COLUMN description;
DROP TABLE store_settings;
