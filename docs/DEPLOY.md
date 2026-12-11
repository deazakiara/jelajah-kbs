# Deploy Jelajah KBS dengan GitHub Actions (CI/CD)

Alurnya: `git push` ke branch `main` → GitHub Actions menjalankan tes, membangun website (`node deploy.mjs`), lalu mengirim hasilnya ke situs CloudPanel **kbs.cloudcomp.my.id**. Backend (login, database, Kobi) ada di Supabase, jadi server cukup melayani file statis.

```
laptop ──git push──► GitHub (deazakiara/jelajah-kbs)
                       └─ Deploy website: tes (itinerary + uji asap Chromium) → build dist/deploy
                                          ──SSH atau FTP──► CloudPanel ──► https://kbs.cloudcomp.my.id
```

Konfigurasi Supabase yang dipakai website (URL project + anon key) ada di `jelajah.config.json`. Nilainya memang publik (ikut terkirim ke browser lewat `config.js`, dibatasi Row Level Security), jadi aman di-commit. **Jangan pernah** menaruh `service_role` key di file ini; `deploy.mjs` akan menolak build kalau itu terjadi.

---

## 1. Sekali saja: siapkan akses ke server

Pilih **salah satu** cara, lalu isi Secrets di GitHub: repo **jelajah-kbs** → **Settings → Secrets and variables → Actions → Secrets → New repository secret**. Workflow memilih cara kirim otomatis dari Secrets yang ada, dengan urutan prioritas A, B, C.

### Cara A — SSH + kunci (rsync)

1. Di laptop: `ssh-keygen -t ed25519 -C "github-actions-kbs" -f kbs_deploy -N ""`.
2. CloudPanel → situs `kbs.cloudcomp.my.id` → tab **SSH/FTP** → tambahkan isi `kbs_deploy.pub` ke SSH key milik site user.
3. Secrets:

   | Nama | Isi |
   |---|---|
   | `SSH_HOST` | alamat server |
   | `SSH_USER` | site user CloudPanel |
   | `SSH_PRIVATE_KEY` | seluruh isi file `kbs_deploy` (kunci privat, jangan di-commit) |
   | `SSH_KNOWN_HOSTS` | opsional, hasil `ssh-keyscan <alamat server>` |
   | `SSH_PORT` | hanya kalau SSH bukan port 22 |

   `rsync` harus terpasang di server. File lama yang sudah tidak ada di build ikut dihapus.

### Cara B — SSH + password (SCP)

Secrets: `SSH_HOST`, `SSH_USER`, `SSH_PASSWORD`, dan `SSH_PORT` kalau bukan 22. Hasil build dikirim sebagai arsip ke `/tmp`, isi folder situs dikosongkan (kecuali `.well-known` dan `.user.ini`), lalu arsip diekstrak di sana.

Untuk cara A dan B, port SSH harus terbuka di **CloudPanel → Security → Firewall**. Folder situs dicari otomatis di `/home/*/htdocs/kbs.cloudcomp.my.id`. Kalau letaknya lain, isi Variable (atau Secret) `DEPLOY_PATH` dengan Root Directory situs.

### Cara C — FTP

1. CloudPanel → **Sites** → `kbs.cloudcomp.my.id` → tab **SSH/FTP** → **Add FTP User**, home directory diarahkan ke root situs (`htdocs/kbs.cloudcomp.my.id`).
2. Secrets:

   | Nama | Isi |
   |---|---|
   | `FTP_SERVER` | alamat server |
   | `FTP_USERNAME` | username FTP (CloudPanel biasanya menambahkan awalan nama site user, salin persis) |
   | `FTP_PASSWORD` | password FTP |
   | `FTP_PROTOCOL` | opsional. Default `ftps`; isi `ftp` hanya kalau server tidak mendukung FTPS |
   | `FTP_DIR` | opsional. Default `./` (folder home user FTP) |

Kalau belum ada Secrets yang diisi, workflow tetap menguji dan membangun website, lalu melewati langkah kirim dengan peringatan kuning (tidak gagal).

## 2. Jalankan deploy

- Otomatis: setiap push ke `main` yang mengubah `src/`, `assets/`, `tests/`, `tools/`, `deploy.mjs`, `jelajah.config.json`, dan file website lain. Tes dijalankan dulu; kalau ada yang gagal, website di server tidak disentuh.
- Manual: tab **Actions** → **Deploy website** → **Run workflow**.

Pantau di tab **Actions**. Langkah terakhir mengecek `https://kbs.cloudcomp.my.id` harus menjawab HTTP 200.

## 3. Workflow yang tersedia

| File | Kapan jalan | Fungsi |
|---|---|---|
| `deploy-web.yml` | push ke `main` yang mengubah file website, atau manual | tes lengkap, build `dist/deploy`, kirim lewat SSH/FTP, cek website |
| `test.yml` | push ke branch selain `main` dan pull request | unit test itinerary, build, uji asap Chromium (mode demo + mock Supabase), tanpa deploy |
| `supabase.yml` | push ke `main` yang mengubah `supabase/` | migrasi database + edge function Kobi. Hanya jalan kalau Variable `SUPABASE_PROJECT_REF` dan Secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` sudah diisi (lihat `SUPABASE.md`) |
| `keepalive.yml` | tiap 3 hari | ping Supabase supaya project gratis tidak dijeda |

Variables opsional (**Settings → Secrets and variables → Actions → Variables**): `SITE_URL` (default `https://kbs.cloudcomp.my.id`), `SUPABASE_URL` dan `SUPABASE_ANON_KEY` (menimpa `jelajah.config.json`), `DEPLOY_PATH`.

## 4. Update sehari-hari

1. Edit file di `src/` (atau `supabase/` untuk database).
2. Coba lokal: `npm install`, `npm run deploy`, lalu `npm run preview` → buka `http://localhost:8080`.
3. `git commit` lalu `git push`. Deploy berjalan otomatis.

Rollback: di GitHub buka commit yang bermasalah → **Revert**, push, dan workflow akan men-deploy versi sebelumnya.

## 5. Catatan cache

Nginx CloudPanel menyimpan file `.js` dan `.css` di cache browser sangat lama. Karena itu `config.js` dan `fonts.css` dipanggil dengan `?v=<hash isi file>` sehingga pengunjung lama otomatis memakai versi baru setiap kali isinya berubah. `index.html` tidak diberi header cache khusus; kalau perubahan belum terlihat, buka di jendela incognito atau tekan Cmd/Ctrl+Shift+R.

## Alternatif tanpa GitHub Actions

Jalankan `npm run deploy`, lalu upload isi folder `dist/deploy` ke `htdocs/kbs.cloudcomp.my.id` lewat File Manager CloudPanel atau klien FTP (FileZilla).
