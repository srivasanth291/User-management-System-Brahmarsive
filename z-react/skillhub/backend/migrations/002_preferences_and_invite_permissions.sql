ALTER TABLE invitations ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS preferences JSONB NOT NULL DEFAULT '{"emailNotifications": true, "courseNotifications": true, "studentNotifications": true}'::jsonb;
