# Deploy Jelajah KBS dengan GitHub Actions (CI/CD)

Alurnya: `git push` ke branch `main` → GitHub Actions menjalankan tes, membangun website (`node deploy.mjs`), lalu mengirim hasilnya ke situs CloudPanel **kbs.cloudcomp.my.id**. Backend (login, database, Kobi) ada di Supabase, jadi server cukup melayani file statis.

```
laptop ──git push──► GitHub (deazakiara/kbs-depd)
                       ├─ Test         : unit test itinerary + uji asap di Chromium
                       └─ Deploy website: build dist/deploy ──FTP atau SSH──► CloudPanel ──► https://kbs.cloudcomp.my.id
```

Konfigurasi Supabase yang dipakai website (URL project + anon key) ada di `jelajah.config.json`. Nilainya memang publik (ikut terkirim ke browser lewat `config.js`, dibatasi Row Level Security), jadi aman di-commit. **Jangan pernah** menaruh `service_role` key di file ini; `deploy.mjs` akan menolak build kalau itu terjadi.

---

## 1. Sekali saja: siapkan akses ke server

Pilih **salah satu** cara. FTP paling mudah karena cukup membuat user di CloudPanel.

### Cara A — FTP (disarankan)

1. Login CloudPanel (`https://hgalih.my.id:8443`) → **Sites** → `kbs.cloudcomp.my.id` → tab **FTP** (atau **SSH/FTP**).
2. **Add FTP User**: isi username (misalnya `kbsdeploy`) dan password yang kuat. Folder (home directory) arahkan ke root situs, yaitu folder `htdocs/kbs.cloudcomp.my.id`.
3. Di GitHub: repo **kbs-depd** → **Settings → Secrets and variables → Actions → Secrets → New repository secret**:

   | Nama | Isi |
   |---|---|
   | `FTP_SERVER` | `hgalih.my.id` |
   | `FTP_USERNAME` | username FTP dari langkah 2 (CloudPanel biasanya menambahkan awalan nama site user, salin persis) |
   | `FTP_PASSWORD` | password FTP dari langkah 2 |
   | `FTP_PROTOCOL` | opsional. Default `ftps`; isi `ftp` hanya kalau server tidak mendukung FTPS |
   | `FTP_DIR` | opsional. Default `./` (folder home user FTP). Isi path lain kalau home user FTP bukan root situs, misalnya `htdocs/kbs.cloudcomp.my.id/` |

### Cara B — SSH + rsync

1. Di laptop: `ssh-keygen -t ed25519 -C "github-actions-kbs" -f kbs_deploy -N ""`.
2. CloudPanel → situs `kbs.cloudcomp.my.id` → tab **SSH/FTP** → tambahkan isi `kbs_deploy.pub` ke SSH key milik site user.
3. Secrets di GitHub:

   | Nama | Isi |
   |---|---|
   | `SSH_HOST` | `hgalih.my.id` |
   | `SSH_USER` | site user CloudPanel |
   | `SSH_PRIVATE_KEY` | seluruh isi file `kbs_deploy` (kunci privat, jangan di-commit) |
   | `DEPLOY_PATH` | Root Directory situs (tab Settings), misalnya `/home/<site-user>/htdocs/kbs.cloudcomp.my.id` |
   | `SSH_KNOWN_HOSTS` | opsional, hasil `ssh-keyscan hgalih.my.id` |
   | `SSH_PORT` | hanya kalau SSH bukan port 22 |

   Port SSH harus terbuka di **CloudPanel → Security → Firewall**, dan `rsync` harus terpasang di server.

Kalau secrets FTP dan SSH sama-sama diisi, SSH yang dipakai. Kalau belum ada yang diisi, workflow tetap membangun dan menguji website, lalu melewati langkah kirim dengan peringatan kuning (tidak gagal).

## 2. Jalankan deploy

- Otomatis: setiap push ke `main` yang mengubah `src/`, `assets/`, `deploy.mjs`, `jelajah.config.json`, dan file website lain.
- Manual: tab **Actions** → **Deploy website** → **Run workflow**.

Pantau di tab **Actions**. Langkah terakhir mengecek `https://kbs.cloudcomp.my.id` harus menjawab HTTP 200.

## 3. Workflow yang tersedia

| File | Kapan jalan | Fungsi |
|---|---|---|
| `test.yml` | setiap push ke `main` dan pull request | unit test itinerary, build, uji asap Chromium (mode demo + mock Supabase) |
| `deploy-web.yml` | push ke `main` yang mengubah file website, atau manual | build `dist/deploy`, kirim lewat FTP/SSH, cek website |
| `supabase.yml` | push ke `main` yang mengubah `supabase/` | migrasi database + edge function Kobi. Hanya jalan kalau Variable `SUPABASE_PROJECT_REF` dan Secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` sudah diisi (lihat `SUPABASE.md`) |
| `keepalive.yml` | tiap 3 hari | ping Supabase supaya project gratis tidak dijeda |

Variables opsional (**Settings → Secrets and variables → Actions → Variables**): `SITE_URL` (default `https://kbs.cloudcomp.my.id`), `SUPABASE_URL` dan `SUPABASE_ANON_KEY` (menimpa `jelajah.config.json`).

## 4. Update sehari-hari

1. Edit file di `src/` (atau `supabase/` untuk database).
2. Coba lokal: `npm install`, `npm run deploy`, lalu `npm run preview` → buka `http://localhost:8080`.
3. `git commit` lalu `git push`. Deploy berjalan otomatis.

Rollback: di GitHub buka commit yang bermasalah → **Revert**, push, dan workflow akan men-deploy versi sebelumnya.

## 5. Catatan cache

Nginx CloudPanel menyimpan file `.js` dan `.css` di cache browser sangat lama. Karena itu `config.js` dan `fonts.css` dipanggil dengan `?v=<hash isi file>` sehingga pengunjung lama otomatis memakai versi baru setiap kali isinya berubah. `index.html` tidak diberi header cache khusus; kalau perubahan belum terlihat, buka di jendela incognito atau tekan Cmd/Ctrl+Shift+R.

## Alternatif tanpa GitHub Actions

Jalankan `npm run deploy`, lalu upload isi folder `dist/deploy` ke `htdocs/kbs.cloudcomp.my.id` lewat File Manager CloudPanel atau klien FTP (FileZilla).
