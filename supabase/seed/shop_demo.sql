-- Jeu de données de démonstration pour la boutique.
-- À exécuter uniquement en local ou dans un projet de test : jamais en production.
begin;

insert into public.shop_products
  (slug, game_key, kind, is_preorder, release_date, active)
values
  ('tee-mirai', 'mirai', 'T-shirt coton bio', true, '2027-03-12', true),
  ('poster-heart', 'heart', 'Poster encadrable', false, null, true),
  ('tote-babylone', 'babylone', 'Sac en toile', false, null, true),
  ('mug-century', 'century', 'Mug céramique', true, '2027-03-12', true),
  ('stickers-yuki', 'yuki', '6 stickers vinyle', false, null, true),
  ('artbook-wave1', 'studio', 'Livre relié, 120 pages', true, '2027-03-12', true)
on conflict (slug) do nothing;

insert into public.shop_product_translations
  (product_id, lang, name, short_description)
select id, 'fr', name, short_description
from (values
  ('tee-mirai', 'T-shirt « Première injection »', 'Le tourbillon de Mirai imprimé en grand dos, marque rose au cœur.'),
  ('poster-heart', 'Poster A2 « Les EX de l’au-delà »', 'L’illustration officielle des quatre héroïnes, papier mat 200 g.'),
  ('tote-babylone', 'Tote bag « Sortie inconnue »', 'Le cube impossible de BABYLONE, sérigraphié sur toile épaisse.'),
  ('mug-century', 'Mug « Take care of me »', 'Un soleil un peu trop présent, pour les matins difficiles.'),
  ('stickers-yuki', 'Pack de stickers « Yuki »', 'Yuki en pause café, en pause tout court, et en pause qui juge.'),
  ('artbook-wave1', 'Artbook « Wave One »', 'Concept art, croquis et notes de la première salve du studio.')
) as seed(slug, name, short_description)
join public.shop_products p on p.slug = seed.slug
on conflict (product_id, lang) do nothing;

insert into public.shop_product_variants
  (product_id, sku, size_label, price_cents, stock)
select p.id, seed.sku, seed.size_label, seed.price_cents, seed.stock
from (values
  ('tee-mirai', 'MIRAI-TEE-S', 'S', 2990, 0),
  ('tee-mirai', 'MIRAI-TEE-M', 'M', 2990, 0),
  ('tee-mirai', 'MIRAI-TEE-L', 'L', 2990, 0),
  ('tee-mirai', 'MIRAI-TEE-XL', 'XL', 2990, 0),
  ('poster-heart', 'HEART-POSTER-A2', 'A2', 1990, 40),
  ('tote-babylone', 'BABYLONE-TOTE', 'Unique', 2200, 25),
  ('mug-century', 'CENTURY-MUG', '33 cl', 1600, 0),
  ('stickers-yuki', 'YUKI-STICKERS', 'Pack de 6', 800, 120),
  ('artbook-wave1', 'WAVE1-ARTBOOK', 'Édition standard', 3490, 0)
) as seed(slug, sku, size_label, price_cents, stock)
join public.shop_products p on p.slug = seed.slug
on conflict (sku) do nothing;

commit;

