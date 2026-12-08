-- Realtime untuk seluruh data yang tampil di website, supaya perubahan muncul tanpa refresh:
-- konten (zona, fasilitas, satwa, titik QR, info destinasi) dan data dasbor pengelola (riwayat, scan QR, survei).
-- Aturan akses tidak berubah: Realtime hanya mengirim baris yang boleh dibaca pemakai menurut policy RLS
-- (riwayat / scan QR / survei tetap hanya sampai ke pengelola destinasi).
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['zones', 'pois', 'animals', 'qr_points', 'destinations', 'change_log', 'qr_scans', 'surveys'] loop
      begin execute format('alter publication supabase_realtime add table public.%I', t); exception when duplicate_object then null; end;
    end loop;
  end if;
end $$;

-- Keramaian kini tiga tingkat. Nilai 3 dari versi lama tetap diterima database dan dibaca aplikasi sebagai 2 (Ramai).
comment on column public.item_status.crowd is '0 sepi, 1 sedang, 2 ramai; null = belum ada laporan. Aplikasi menyembunyikan laporan yang lebih tua dari 3 jam.';
