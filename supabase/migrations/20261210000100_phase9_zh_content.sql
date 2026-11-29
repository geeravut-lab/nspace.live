-- เนื้อหาประกาศภาษาจีน (ตัวย่อ): ไม่บังคับ — ไม่มี = แสดงอังกฤษ/ไทยตามเดิม
alter table public.listings add column if not exists title_zh text check (title_zh is null or length(title_zh) <= 140);
alter table public.listings add column if not exists description_zh text check (description_zh is null or length(description_zh) <= 6000);

create or replace function public.listings_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (old.title_th, old.title_en, old.title_zh, old.description_th, old.description_en, old.description_zh, old.property_type, old.source_type, old.province,
      old.district, old.usable_area_sqm, old.land_area_sqw, old.bedrooms, old.bathrooms, old.status)
     is distinct from
     (new.title_th, new.title_en, new.title_zh, new.description_th, new.description_en, new.description_zh, new.property_type, new.source_type, new.province,
      new.district, new.usable_area_sqm, new.land_area_sqw, new.bedrooms, new.bathrooms, new.status) then
    insert into public.listing_versions (listing_id, snapshot, changed_by)
    values (old.id, to_jsonb(old) - 'search_text', (select auth.uid()));
  end if;
  return new;
end $$;
