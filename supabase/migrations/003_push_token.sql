-- Migration 003: push notification token
ALTER TABLE users ADD COLUMN IF NOT EXISTS push_token text;
