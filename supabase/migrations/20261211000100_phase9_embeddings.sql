-- ค้นตามความหมาย (semantic search) ให้ผู้ช่วย AI: เวกเตอร์ของข้อความประกาศสาธารณะ (ไม่มีข้อมูลเจ้าของ/ติดต่อ)
-- เขียน/อ่านด้วย service role เท่านั้น; ผลลัพธ์ที่ผู้ใช้เห็นต้องผ่าน RLS ของ listings อีกชั้นเสมอ
create extension if not exists vector with schema extensions;

create table if not exists public.listing_embeddings (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  model text not null,
  embedding extensions.vector(768) not null,
  content_hash text not null,
  updated_at timestamptz not null default now()
);
alter table public.listing_embeddings enable row level security;
revoke all on public.listing_embeddings from anon, authenticated;
grant all on public.listing_embeddings to service_role;
create index if not exists listing_embeddings_hnsw on public.listing_embeddings using hnsw (embedding extensions.vector_cosine_ops);

-- ประกาศที่ยังไม่มี/ล้าสมัยของเวกเตอร์ (เผยแพร่แล้ว ไม่ลับ)
create or replace function public.listings_needing_embedding(p_limit integer) returns table (id uuid)
language sql stable security definer set search_path = '' as $$
  select l.id from public.listings l left join public.listing_embeddings e on e.listing_id = l.id
  where l.status in ('published', 'reserved') and l.deleted_at is null and l.off_market = false
    and (e.listing_id is null or e.updated_at < l.updated_at)
  order by coalesce(e.updated_at, 'epoch'::timestamptz)
  limit least(greatest(p_limit, 1), 50)
$$;
revoke all on function public.listings_needing_embedding(integer) from public, anon, authenticated;
grant execute on function public.listings_needing_embedding(integer) to service_role;

-- ใกล้เคียงตามความหมาย (cosine) เฉพาะประกาศที่เผยแพร่และไม่ลับ
create or replace function public.match_listings(p_query extensions.vector(768), p_limit integer) returns table (id uuid, score double precision)
language sql stable security definer set search_path = '' as $$
  select e.listing_id, 1 - (e.embedding operator(extensions.<=>) p_query)
  from public.listing_embeddings e join public.listings l on l.id = e.listing_id
  where l.status in ('published', 'reserved') and l.deleted_at is null and l.off_market = false
  order by e.embedding operator(extensions.<=>) p_query
  limit least(greatest(p_limit, 1), 50)
$$;
revoke all on function public.match_listings(extensions.vector, integer) from public, anon, authenticated;
grant execute on function public.match_listings(extensions.vector, integer) to service_role;
