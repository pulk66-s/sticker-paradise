-- Re-run on every API start: explicit ids + ON CONFLICT keep it idempotent,
-- and setval keeps admin-created sizes from colliding with these ids.
INSERT INTO sizes (id, label, width_mm, height_mm, price) VALUES
    (1, 'Small (5 cm)', 50, 50, 2.50),
    (2, 'Medium (7.5 cm)', 75, 75, 3.50),
    (3, 'Large (10 cm)', 100, 100, 4.50),
    (4, 'XL (15 cm)', 150, 150, 6.90)
ON CONFLICT (id) DO NOTHING;
SELECT setval(pg_get_serial_sequence('sizes', 'id'), GREATEST((SELECT MAX(id) FROM sizes), 1));
