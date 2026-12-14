-- Boutique Youthseiko — schéma de base (catalogue, commandes, stock).
-- À appliquer sur le projet Supabase du site, jamais sur la base du jeu HEART.
-- Les prix sont toujours relus en base ; aucun montant ne vient du navigateur.
begin;

create sequence public.shop_order_number_seq start 1;

create table public.shop_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  game_key text not null check (game_key in ('mirai','heart','babylone','century','studio','yuki')),
  kind text not null check (char_length(btrim(kind)) between 1 and 80),
  is_preorder boolean not null default false,
  release_date date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shop_products_preorder_date check (not is_preorder or release_date is not null)
);

create table public.shop_product_translations (
  product_id uuid not null references public.shop_products(id) on delete cascade,
  lang text not null check (lang in ('fr','en','ja')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  short_description text not null default '',
  description text not null default '',
  shipping_note text not null default '',
  primary key (product_id, lang)
);

create table public.shop_product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.shop_products(id) on delete cascade,
  sku text not null unique check (sku ~ '^[A-Z0-9][A-Z0-9-]{2,39}$'),
  size_label text,
  color_label text,
  price_cents integer not null check (price_cents between 100 and 1000000),
  stock integer not null default 0 check (stock >= 0),
  weight_g integer not null default 0 check (weight_g >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shop_variants_product on public.shop_product_variants(product_id) where active;

create table public.shop_product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.shop_products(id) on delete cascade,
  variant_id uuid references public.shop_product_variants(id) on delete set null,
  path text not null check (path ~ '^/'),
  alt_fr text not null default '',
  alt_en text not null default '',
  alt_ja text not null default '',
  position integer not null default 0 check (position between 0 and 99)
);
create index shop_images_product on public.shop_product_images(product_id, position);

create table public.shop_orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  email text not null check (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$'),
  status text not null default 'pending' check (status in (
    'pending','paid','preorder_paid','expired','payment_failed',
    'refunded','shipped','cancelled','paid_stock_issue'
  )),
  preorder boolean not null default false,
  subtotal_cents integer not null default 0 check (subtotal_cents >= 0),
  shipping_cents integer not null default 0 check (shipping_cents >= 0),
  total_cents integer not null default 0 check (total_cents = subtotal_cents + shipping_cents),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  shipping_address jsonb,
  locale text not null default 'fr' check (locale in ('fr','en','ja')),
  stripe_session_id text unique,
  stripe_payment_intent text,
  reserved_until timestamptz,
  paid_at timestamptz,
  shipped_at timestamptz,
  tracking_number text,
  tracking_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shop_orders_paid_consistency check (
    status not in ('paid','preorder_paid','shipped') or paid_at is not null
  )
);
create index shop_orders_user on public.shop_orders(user_id, created_at desc) where user_id is not null;
create index shop_orders_pending on public.shop_orders(reserved_until) where status = 'pending';
create index shop_orders_payment_intent on public.shop_orders(stripe_payment_intent)
  where stripe_payment_intent is not null;

create table public.shop_order_items (
  id bigserial primary key,
  order_id uuid not null references public.shop_orders(id) on delete cascade,
  variant_id uuid not null references public.shop_product_variants(id) on delete restrict,
  product_name text not null,
  variant_label text not null default '',
  unit_price_cents integer not null check (unit_price_cents > 0),
  qty integer not null check (qty between 1 and 20),
  line_total_cents integer not null check (line_total_cents = unit_price_cents * qty),
  stock_reserved boolean not null default false,
  stock_held boolean not null default false
);
create index shop_order_items_order on public.shop_order_items(order_id);
create index shop_order_items_variant on public.shop_order_items(variant_id);

create table public.shop_inventory_movements (
  id bigserial primary key,
  variant_id uuid not null references public.shop_product_variants(id) on delete restrict,
  delta integer not null check (delta <> 0),
  reason text not null check (reason in ('reservation','release','refund','manual')),
  order_id uuid references public.shop_orders(id) on delete set null,
  created_at timestamptz not null default now()
);
create index shop_movements_variant on public.shop_inventory_movements(variant_id, created_at desc);
create index shop_movements_order on public.shop_inventory_movements(order_id) where order_id is not null;

create table public.shop_stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);

create function public.shop_touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger shop_products_touch before update on public.shop_products
for each row execute function public.shop_touch_updated_at();
create trigger shop_variants_touch before update on public.shop_product_variants
for each row execute function public.shop_touch_updated_at();
create trigger shop_orders_touch before update on public.shop_orders
for each row execute function public.shop_touch_updated_at();

-- Catalogue : lecture publique des éléments actifs, aucune écriture cliente.
alter table public.shop_products enable row level security;
alter table public.shop_product_translations enable row level security;
alter table public.shop_product_variants enable row level security;
alter table public.shop_product_images enable row level security;
alter table public.shop_orders enable row level security;
alter table public.shop_order_items enable row level security;
alter table public.shop_inventory_movements enable row level security;
alter table public.shop_stripe_events enable row level security;

revoke all on public.shop_products, public.shop_product_translations,
  public.shop_product_variants, public.shop_product_images,
  public.shop_orders, public.shop_order_items,
  public.shop_inventory_movements, public.shop_stripe_events
from anon, authenticated;
revoke all on sequence public.shop_order_number_seq from anon, authenticated;
revoke all on sequence public.shop_order_items_id_seq from anon, authenticated;
revoke all on sequence public.shop_inventory_movements_id_seq from anon, authenticated;

grant select on public.shop_products, public.shop_product_translations,
  public.shop_product_variants, public.shop_product_images
to anon, authenticated;
grant select on public.shop_orders, public.shop_order_items to authenticated;

create policy shop_products_public_read on public.shop_products
for select to anon, authenticated using (active);

create policy shop_translations_public_read on public.shop_product_translations
for select to anon, authenticated using (
  exists (select 1 from public.shop_products p where p.id = product_id and p.active)
);

create policy shop_variants_public_read on public.shop_product_variants
for select to anon, authenticated using (
  active and exists (select 1 from public.shop_products p where p.id = product_id and p.active)
);

create policy shop_images_public_read on public.shop_product_images
for select to anon, authenticated using (
  exists (select 1 from public.shop_products p where p.id = product_id and p.active)
);

-- Un joueur connecté ne voit que ses propres commandes ; les invités passent par l'email.
create policy shop_orders_own_read on public.shop_orders
for select to authenticated using ((select auth.uid()) = user_id);

create policy shop_order_items_own_read on public.shop_order_items
for select to authenticated using (
  exists (
    select 1 from public.shop_orders o
    where o.id = order_id and o.user_id = (select auth.uid())
  )
);

commit;
