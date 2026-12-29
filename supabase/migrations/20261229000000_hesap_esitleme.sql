-- NotQuest: hesap ve cihazlar arası eşitleme.
-- Kararlar: docs/decisions/0001-hesap-esitleme.md
-- Supabase panelinde SQL Editor'e bir kez yapıştırılıp çalıştırılır. Hata olursa hiçbir şey uygulanmaz.

begin;

-- 1. Tablolar ---------------------------------------------------------------

create sequence public.kayit_sira;

create table public.kayitlar (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tur text not null check (tur in ('ders', 'bolum', 'vize', 'boss', 'gun', 'zor', 'rovans', 'icerik')),
  anahtar text not null check (char_length(anahtar) between 1 and 300),
  ust text check (char_length(ust) <= 100), -- bağlı olduğu ders ya da bölüm; o silinince bu da gider
  veri jsonb,
  guncel bigint not null, -- değişikliğin yapıldığı an (ms)
  silindi boolean not null default false,
  cihaz text not null check (char_length(cihaz) <= 64), -- yazan cihaz kendi yazdığını geri indirmesin
  sira bigint not null, -- sunucunun verdiği artan sıra; cihazlar "bundan sonrası" diye sorar
  primary key (user_id, tur, anahtar),
  check (pg_column_size(veri) <= 262144)
);

create index kayitlar_sira on public.kayitlar (user_id, sira);
create index kayitlar_ust on public.kayitlar (user_id, ust);

-- Slayt metinleri ayrı: ders listesi inerken metinler inmesin. Satır bir kez yazılır, değişmez.
create table public.metinler (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bolum_id text not null check (char_length(bolum_id) between 1 and 100),
  metin text not null check (char_length(metin) <= 400000),
  primary key (user_id, bolum_id)
);

-- 2. Birleştirme kurallarının sunucu tarafı ---------------------------------
-- lib/esitleme/birlestir.ts ile aynı kurallar. "return null" satırı atlar; cihaz atlananı ayrıca sorar.

create function public.kayit_oncesi() returns trigger
language plpgsql set search_path = '' as $$
declare
  simdi bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  -- Aynı kullanıcının yazmaları sıraya girer; yoksa küçük sıra numaralı kayıt geç görünüp atlanabilir.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));

  -- Silinmiş dersin ya da bölümün altına kayıt eklenmez.
  if new.ust is not null and not (new.tur = 'bolum' and new.silindi) and exists (
    select 1 from public.kayitlar k
    where k.user_id = new.user_id and k.tur in ('ders', 'bolum') and k.anahtar = new.ust and k.silindi
  ) then
    return null;
  end if;

  new.guncel := least(new.guncel, simdi + 1000); -- ileri giden cihaz saati herkesi ezmesin

  if tg_op = 'UPDATE' then
    if new.tur in ('boss', 'gun', 'zor') then
      return null; -- küme: zaten var
    elsif new.tur in ('ders', 'bolum') and old.silindi then
      return null; -- silme kalıcı
    elsif new.guncel < old.guncel and not (new.tur in ('ders', 'bolum') and new.silindi) then
      return null; -- eski değişiklik yeninin üstüne yazamaz
    end if;
  end if;

  if new.silindi then
    new.veri := null; -- silinenin içeriği de kalmasın
  end if;
  new.sira := nextval('public.kayit_sira');
  return new;
end $$;

create trigger kayit_oncesi before insert or update on public.kayitlar
  for each row execute function public.kayit_oncesi();

-- Ders ya da bölüm silinince altındaki her şey de silinir.
create function public.kayit_silinince() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.tur = 'ders' then
    update public.kayitlar set silindi = true, guncel = greatest(guncel, new.guncel), cihaz = new.cihaz
    where user_id = new.user_id and tur = 'bolum' and ust = new.anahtar and not silindi;
  else
    delete from public.metinler where user_id = new.user_id and bolum_id = new.anahtar;
  end if;
  delete from public.kayitlar where user_id = new.user_id and ust = new.anahtar and tur <> 'bolum';
  return null;
end $$;

create trigger kayit_silinince after insert or update on public.kayitlar
  for each row when (new.silindi and new.tur in ('ders', 'bolum'))
  execute function public.kayit_silinince();

create function public.metin_oncesi() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from public.kayitlar k
    where k.user_id = new.user_id and k.tur = 'bolum' and k.anahtar = new.bolum_id and k.silindi
  ) then
    return null;
  end if;
  return new;
end $$;

create trigger metin_oncesi before insert on public.metinler
  for each row execute function public.metin_oncesi();

-- 3. Kullanıcı başına sınır: bir hesap ücretsiz veritabanını dolduramasın ----

create function public.depo_siniri() returns trigger
language plpgsql set search_path = '' as $$
declare
  asildi boolean;
begin
  if tg_table_name = 'metinler' then
    select coalesce(sum(octet_length(metin)), 0) > 30 * 1024 * 1024 into asildi
    from public.metinler where user_id = auth.uid();
  else
    select count(*) > 20000 or coalesce(sum(pg_column_size(veri)), 0) > 30 * 1024 * 1024 into asildi
    from public.kayitlar where user_id = auth.uid();
  end if;
  if asildi then
    raise exception 'depo_dolu';
  end if;
  return null;
end $$;

create trigger depo_siniri after insert or update on public.kayitlar
  for each statement execute function public.depo_siniri();
create trigger depo_siniri after insert on public.metinler
  for each statement execute function public.depo_siniri();

-- 4. Yetkiler ve RLS: kullanıcı yalnızca kendi satırına erişir ---------------

alter table public.kayitlar enable row level security;
alter table public.metinler enable row level security;

revoke all on public.kayitlar, public.metinler from public, anon, authenticated;
revoke all on sequence public.kayit_sira from public, anon, authenticated;
revoke all on function public.kayit_oncesi(), public.kayit_silinince(), public.metin_oncesi(), public.depo_siniri()
  from public, anon, authenticated;

-- user_id ve sira bilerek yok: ikisini de sunucu koyar.
grant select, delete on public.kayitlar to authenticated;
grant insert (tur, anahtar, ust, veri, guncel, silindi, cihaz) on public.kayitlar to authenticated;
grant update (tur, anahtar, ust, veri, guncel, silindi, cihaz) on public.kayitlar to authenticated;
grant select, delete on public.metinler to authenticated;
grant insert (bolum_id, metin) on public.metinler to authenticated;
grant usage on sequence public.kayit_sira to authenticated;

create policy "kendi kayitlari" on public.kayitlar for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "kendi metinleri" on public.metinler for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 5. Hesap silme --------------------------------------------------------------
-- Yetki sunucuda: parametre almaz, yalnızca oturumdaki kullanıcıyı siler. Satırlar "on delete cascade" ile gider.

create function public.hesabimi_sil() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'oturum yok' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
  if not found then -- yetki yetmezse sessizce "silindi" denmesin
    raise exception 'hesap silinemedi';
  end if;
end $$;

revoke all on function public.hesabimi_sil() from public, anon, authenticated;
grant execute on function public.hesabimi_sil() to authenticated;

commit;
