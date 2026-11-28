-- ผู้ให้บริการข้อมูลสถานที่รอบทรัพย์ (Practical Living Score) — แถวเดียว; API key เก็บแบบเข้ารหัส ห้าม client อ่าน
create table if not exists public.places_provider (
  id smallint primary key default 1 check (id = 1),
  provider text not null default 'overpass' check (provider in ('overpass', 'geoapify')),
  key_enc text check (key_enc is null or length(key_enc) <= 2000),
  updated_at timestamptz not null default now()
);
insert into public.places_provider (id) values (1) on conflict (id) do nothing;
alter table public.places_provider enable row level security;
revoke all on public.places_provider from anon, authenticated;
drop trigger if exists places_provider_touch on public.places_provider;
create trigger places_provider_touch before update on public.places_provider for each row execute function public.touch_updated_at();
grant all on public.places_provider to service_role;
