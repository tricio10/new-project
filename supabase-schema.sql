create table if not exists public.shop_settings (
  id text primary key default 'default',
  shop_name text not null default 'Boutique WhatsApp',
  tagline text not null default 'Commandes simples et rapides',
  description text not null default '',
  whatsapp_number text not null default '',
  currency text not null default 'FCFA',
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id text primary key,
  name text not null,
  description text not null default '',
  price numeric(12, 2) not null default 0,
  stock integer not null default 0,
  image_url text not null default '',
  category_id text references public.categories(id) on delete restrict,
  visible boolean not null default true,
  featured boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.shop_settings enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;

drop policy if exists "Public can read shop settings" on public.shop_settings;
create policy "Public can read shop settings"
on public.shop_settings for select
using (true);

drop policy if exists "Admins can manage shop settings" on public.shop_settings;
create policy "Admins can manage shop settings"
on public.shop_settings for all
to authenticated
using (true)
with check (true);

drop policy if exists "Public can read categories" on public.categories;
create policy "Public can read categories"
on public.categories for select
using (true);

drop policy if exists "Admins can manage categories" on public.categories;
create policy "Admins can manage categories"
on public.categories for all
to authenticated
using (true)
with check (true);

drop policy if exists "Public can read visible products" on public.products;
create policy "Public can read visible products"
on public.products for select
using (visible = true or auth.role() = 'authenticated');

drop policy if exists "Admins can manage products" on public.products;
create policy "Admins can manage products"
on public.products for all
to authenticated
using (true)
with check (true);

insert into public.shop_settings (id)
values ('default')
on conflict (id) do nothing;

-- Optionnel pour les images :
-- 1. Dans Supabase Storage, creez un bucket public nomme "product-images".
-- 2. Uploadez les images des produits.
-- 3. Copiez l'URL publique dans le champ "Image URL" du produit.
