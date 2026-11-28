-- ราคาต่ำสุดที่ใช้เรียง/กรอง (PostgREST เรียงแม่ตามคอลัมน์ลูกไม่ได้ จึงเก็บสรุปไว้ที่ listings)
--  min_sale_thb = ราคาซื้อต่ำสุด (ขาย + ขายดาวน์) · min_rent_thb = ค่าเช่ารายเดือนต่ำสุด (เช่ายาว)
alter table public.listings add column if not exists min_sale_thb numeric(14,2);
alter table public.listings add column if not exists min_rent_thb numeric(14,2);
create index if not exists listings_min_sale_idx on public.listings (min_sale_thb) where min_sale_thb is not null;
create index if not exists listings_min_rent_idx on public.listings (min_rent_thb) where min_rent_thb is not null;

create or replace function public.listings_rollup(lid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.listings l set
    min_sale_thb = (select min(o.price_thb) from public.listing_offers o where o.listing_id = lid and o.active and o.offer_type in ('sale', 'down_transfer')),
    min_rent_thb = (select min(o.price_thb) from public.listing_offers o where o.listing_id = lid and o.active and o.offer_type = 'rent')
  where l.id = lid;
end $$;

create or replace function public.offers_rollup_trg() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.listings_rollup(coalesce(new.listing_id, old.listing_id));
  return null;
end $$;
drop trigger if exists offers_rollup on public.listing_offers;
create trigger offers_rollup after insert or update or delete on public.listing_offers for each row execute function public.offers_rollup_trg();
revoke all on function public.listings_rollup(uuid), public.offers_rollup_trg() from public, anon, authenticated;
grant execute on function public.listings_rollup(uuid) to service_role;
select public.listings_rollup(id) from public.listings;
