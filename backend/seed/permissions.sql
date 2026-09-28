-- The first account registered on the auth service (user id 1) manages the
-- catalog. Grant more admins by inserting rows like this one.
INSERT INTO permissions (id, user_id, target, action) VALUES
    (1, 1, 'catalog', 'write')
ON CONFLICT (id) DO NOTHING;
SELECT setval(pg_get_serial_sequence('permissions', 'id'), GREATEST((SELECT MAX(id) FROM permissions), 1));
