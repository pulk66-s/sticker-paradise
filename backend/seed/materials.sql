INSERT INTO materials (id, label, surcharge) VALUES
    (1, 'Matte vinyl', 0.00),
    (2, 'Glossy vinyl', 0.50),
    (3, 'Transparent', 1.00),
    (4, 'Holographic', 1.50)
ON CONFLICT (id) DO NOTHING;
SELECT setval(pg_get_serial_sequence('materials', 'id'), GREATEST((SELECT MAX(id) FROM materials), 1));
