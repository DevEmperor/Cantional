-- A new e-mail address only replaces the old one after it has been confirmed.
ALTER TABLE users ADD COLUMN pending_email TEXT;
