-- แก้: นโยบายอ่านของ anon เรียก is_staff(uid) ไม่ได้ (ไม่มีสิทธิ์ execute) → anon อ่านประกาศไม่ได้เลย
-- ใช้ฟังก์ชันไม่มีพารามิเตอร์ is_staff_me() ที่ตอบเฉพาะ "ผู้เรียกเอง" (anon = false) จึงเปิด execute ให้ anon ได้โดยไม่รั่วว่า uuid ไหนเป็นแอดมิน
create or replace function public.is_staff_me() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.is_staff((select auth.uid())), false)
$$;
revoke all on function public.is_staff_me() from public;
grant execute on function public.is_staff_me() to anon, authenticated, service_role;

drop policy if exists listings_select on public.listings;
create policy listings_select on public.listings for select to anon, authenticated using (
  (deleted_at is null and status in ('published', 'reserved', 'sold', 'rented'))
  or owner_id = (select auth.uid())
  or (select public.is_staff_me())
);

drop policy if exists private_select on public.listing_private;
create policy private_select on public.listing_private for select to authenticated using (
  public.listing_is_mine(listing_id) or (select public.is_staff_me())
);

drop policy if exists offers_select on public.listing_offers;
create policy offers_select on public.listing_offers for select to anon, authenticated using (
  (active and public.listing_is_public(listing_id) and (offer_type <> 'rent_short' or license_status = 'verified'))
  or public.listing_is_mine(listing_id)
  or (select public.is_staff_me())
);

drop policy if exists media_select on public.listing_media;
create policy media_select on public.listing_media for select to anon, authenticated using (
  public.listing_is_public(listing_id) or public.listing_is_mine(listing_id) or (select public.is_staff_me())
);

drop policy if exists price_hist_select on public.listing_price_history;
create policy price_hist_select on public.listing_price_history for select to anon, authenticated using (
  public.listing_is_public(listing_id) or public.listing_is_mine(listing_id) or (select public.is_staff_me())
);

drop policy if exists versions_select on public.listing_versions;
create policy versions_select on public.listing_versions for select to authenticated using (
  public.listing_is_mine(listing_id) or (select public.is_staff_me())
);
