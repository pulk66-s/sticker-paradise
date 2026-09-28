-- Starter catalog. The images are uploaded to the bucket by the
-- `minio-init` service in docker-compose.yml (infra/minio/catalog/).
INSERT INTO stickers (id, creator_id, title, description, image_key, visibility, base_price, created_at) VALUES
    (1, 1, 'Sunny Side Up', 'A cheerful fried egg that never gets cold.', 'catalog/sunny-side-up.svg', 'catalog', 1.00, NOW()),
    (2, 1, 'Rust Crab', 'A friendly crab for every laptop lid.', 'catalog/rust-crab.svg', 'catalog', 1.50, NOW()),
    (3, 1, 'Rainbow Cloud', 'Soft, fluffy, colorful.', 'catalog/rainbow-cloud.svg', 'catalog', 1.00, NOW()),
    (4, 1, 'Pixel Heart', 'Eight bits of love.', 'catalog/pixel-heart.svg', 'catalog', 0.80, NOW()),
    (5, 1, 'Coffee First', 'For people who need a moment.', 'catalog/coffee-first.svg', 'catalog', 1.20, NOW()),
    (6, 1, 'Tiny Cactus', 'Low maintenance, high spirits.', 'catalog/tiny-cactus.svg', 'catalog', 1.00, NOW())
ON CONFLICT (id) DO NOTHING;
SELECT setval(pg_get_serial_sequence('stickers', 'id'), GREATEST((SELECT MAX(id) FROM stickers), 1));
