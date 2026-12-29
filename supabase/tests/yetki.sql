-- Yetki (RLS) ve sunucu tarafı birleştirme testleri: iki kullanıcı, tek işlem, sonunda geri alınır.
-- Yalnızca yerel ya da boş bir projede çalıştır:
--   psql "<yerel veritabanı adresi>" -v ON_ERROR_STOP=1 -f supabase/tests/yetki.sql
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.invalid'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.invalid');

create function pg_temp.gir(harf text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || harf, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.dogru(ne text, kosul boolean) returns void language plpgsql as $$
begin
  if kosul is not true then raise exception 'BAŞARISIZ: %', ne; end if;
  raise notice 'geçti: %', ne;
end $$;
create function pg_temp.reddedilir(ne text, komut text, kod text) returns void language plpgsql as $$
begin
  begin
    execute komut;
  exception when others then
    if sqlstate <> kod then raise exception 'BAŞARISIZ: % (beklenen %, gelen % %)', ne, kod, sqlstate, sqlerrm; end if;
    raise notice 'geçti: %', ne;
    return;
  end;
  raise exception 'BAŞARISIZ: % (reddedilmedi)', ne;
end $$;
create function pg_temp.yaz(t text, a text, u text, v jsonb, g bigint, s boolean default false) returns void language sql as $$
  insert into public.kayitlar (tur, anahtar, ust, veri, guncel, silindi, cihaz) values (t, a, u, v, g, s, 'test')
  on conflict (user_id, tur, anahtar) do update set veri = excluded.veri, guncel = excluded.guncel, silindi = excluded.silindi, ust = excluded.ust, cihaz = excluded.cihaz;
$$;

set local role authenticated;

-- a kullanıcısı
select pg_temp.gir('a');
select pg_temp.yaz('ders', 'd1', null, '{"ders":"a dersi"}', 100);
select pg_temp.yaz('bolum', 'b1', 'd1', '{"hafta":1}', 100);
select pg_temp.yaz('icerik', 'not:b1:ozet', 'b1', '"not"', 100);
select pg_temp.yaz('rovans', 'd1:vize', 'd1', '{}', 100);
insert into public.metinler (bolum_id, metin) values ('b1', 'a kullanıcısının slaytı');

-- b kullanıcısı a'nın hiçbir şeyine ulaşamaz
select pg_temp.gir('b');
select pg_temp.dogru('b, a''nın kayıtlarını görmez', (select count(*) from public.kayitlar) = 0);
select pg_temp.dogru('b, a''nın metinlerini görmez', (select count(*) from public.metinler) = 0);
update public.kayitlar set veri = '{"ders":"ele geçirildi"}', guncel = 999;
delete from public.kayitlar;
delete from public.metinler;
select pg_temp.yaz('ders', 'd1', null, '{"ders":"b dersi"}', 100); -- aynı anahtar, ayrı kullanıcı
select pg_temp.reddedilir('b, a adına kayıt ekleyemez',
  $$insert into public.kayitlar (user_id, tur, anahtar, guncel, cihaz) values ('00000000-0000-0000-0000-00000000000a', 'gun', 'x', 1, 't')$$, '42501');
select pg_temp.reddedilir('b, kaydını a''ya devredemez',
  $$update public.kayitlar set user_id = '00000000-0000-0000-0000-00000000000a'$$, '42501');
select pg_temp.reddedilir('b, a adına metin ekleyemez',
  $$insert into public.metinler (user_id, bolum_id, metin) values ('00000000-0000-0000-0000-00000000000a', 'x', 'x')$$, '42501');
select pg_temp.reddedilir('sıra numarası elle verilemez',
  $$insert into public.kayitlar (tur, anahtar, guncel, cihaz, sira) values ('gun', 'x', 1, 't', 1)$$, '42501');

select pg_temp.gir('a');
select pg_temp.dogru('a''nın verisi yerinde', (select count(*) from public.kayitlar) = 4 and (select count(*) from public.metinler) = 1);
select pg_temp.dogru('a''nın dersi değişmedi', (select veri ->> 'ders' from public.kayitlar where tur = 'ders') = 'a dersi');

-- birleştirme kuralları
select pg_temp.yaz('ders', 'd1', null, '{"ders":"eski"}', 50);
select pg_temp.dogru('eski değişiklik yeninin üstüne yazamaz', (select veri ->> 'ders' from public.kayitlar where tur = 'ders') = 'a dersi');
select pg_temp.yaz('ders', 'd1', null, '{"ders":"yeni"}', 150);
select pg_temp.dogru('yeni değişiklik yazılır', (select veri ->> 'ders' from public.kayitlar where tur = 'ders') = 'yeni');
select pg_temp.yaz('rovans', 'd1:vize', 'd1', null, 200, true);
select pg_temp.yaz('rovans', 'd1:vize', 'd1', '{"eski":1}', 150);
select pg_temp.dogru('silinen rövanş eski kayıtla dirilmez', (select silindi from public.kayitlar where tur = 'rovans'));
select pg_temp.yaz('rovans', 'd1:vize', 'd1', '{"yeni":1}', 300);
select pg_temp.dogru('sonradan kaybedilince rövanş yeniden açılır', (select not silindi from public.kayitlar where tur = 'rovans'));
select pg_temp.yaz('vize', 'd1', 'd1', '[1]', 99999999999999);
select pg_temp.dogru('ileri giden saat şimdiye çekilir',
  (select guncel < extract(epoch from clock_timestamp()) * 1000 + 2000 from public.kayitlar where tur = 'vize'));

-- silme kalıcı, altındakiler de gider
select pg_temp.yaz('ders', 'd1', null, null, 10, true);
select pg_temp.dogru('ders silindi, içeriği boşaldı', (select silindi and veri is null from public.kayitlar where tur = 'ders'));
select pg_temp.dogru('bölüm silme kaydına döndü', (select silindi and veri is null from public.kayitlar where tur = 'bolum'));
select pg_temp.dogru('not, vize ve rövanş gitti', (select count(*) from public.kayitlar where tur in ('icerik', 'vize', 'rovans')) = 0);
select pg_temp.dogru('slayt metni gitti', (select count(*) from public.metinler) = 0);
select pg_temp.yaz('ders', 'd1', null, '{"ders":"dirildi"}', 99999999999999);
select pg_temp.dogru('silinen ders dirilmez', (select silindi from public.kayitlar where tur = 'ders'));
select pg_temp.yaz('bolum', 'b2', 'd1', '{"hafta":2}', 400);
select pg_temp.yaz('icerik', 'not:b1:ozet', 'b1', '"not"', 400);
insert into public.metinler (bolum_id, metin) values ('b1', 'geç gelen');
select pg_temp.dogru('silinen dersin altına kayıt ve metin eklenmez',
  (select count(*) from public.kayitlar where tur in ('icerik') or anahtar = 'b2') = 0 and (select count(*) from public.metinler) = 0);

-- kullanıcı başına sınır
select pg_temp.reddedilir('400.000 karakterden uzun metin reddedilir',
  $$insert into public.metinler (bolum_id, metin) values ('uzun', repeat('x', 400001))$$, '23514');
select pg_temp.reddedilir('30 MB metin sınırı',
  $$insert into public.metinler (bolum_id, metin) select 'm' || i, repeat('x', 400000) from generate_series(1, 80) i$$, 'P0001');
select pg_temp.reddedilir('20.000 kayıt sınırı',
  $$insert into public.kayitlar (tur, anahtar, guncel, cihaz) select 'gun', 'g' || i, 1, 't' from generate_series(1, 20001) i$$, 'P0001');

-- hesap silme yalnızca kendini siler
select public.hesabimi_sil();
reset role;
select pg_temp.dogru('a silindi, b duruyor', (select array_agg(email::text) from auth.users where id::text like '00000000-0000-0000-0000-00000000000_') = array['b@test.invalid']);
select pg_temp.dogru('a''nın satırları da silindi', (select count(*) from public.kayitlar where user_id = '00000000-0000-0000-0000-00000000000a') = 0);
select pg_temp.dogru('b''nin dersi duruyor', (select veri ->> 'ders' from public.kayitlar where user_id = '00000000-0000-0000-0000-00000000000b') = 'b dersi');

-- girişsiz erişim
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select pg_temp.reddedilir('girişsiz kayıt okunamaz', 'select * from public.kayitlar', '42501');
select pg_temp.reddedilir('girişsiz metin okunamaz', 'select * from public.metinler', '42501');
select pg_temp.reddedilir('girişsiz hesap silinemez', 'select public.hesabimi_sil()', '42501');

rollback;
