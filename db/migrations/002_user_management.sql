-- User management: allow administrators to deactivate staff accounts.
ALTER TABLE users
ADD COLUMN is_active boolean NOT NULL DEFAULT true;

CREATE INDEX users_role_active_idx
ON users (role, is_active);
