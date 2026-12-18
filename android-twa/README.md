# Build APK Android (GitHub Actions + TWA)

Konfigurasi di folder ini membungkus **Coney Executive Dashboard** versi web online menjadi file **`.apk` Android** secara otomatis lewat **GitHub Actions**, tanpa perlu menginstal Android Studio di komputer Anda.

## Cara Mendapatkan File `.apk`

1. Unggah (push/ekspor) seluruh repositori proyek ini ke akun **GitHub** Anda.
2. Buka repositori Anda di GitHub, lalu masuk ke tab **Actions**.
3. Di sidebar kiri, pilih workflow **Build Android APK (TWA)**.
4. Klik **Run workflow** (Anda dapat membiarkan kolom `app_url` kosong untuk memakai URL bawaan, atau mengisi URL aplikasi Anda sendiri jika men-deploy di domain lain) → klik tombol hijau **Run workflow**.
5. Tunggu ±2–4 menit hingga proses selesai (centang hijau).
6. Buka hasil run tersebut, gulir ke bawah ke bagian **Artifacts**, lalu klik **Coney-Executive-Dashboard-APK** untuk mengunduh file `.apk`.
7. Kirim file `.apk` ke HP Android Anda, lalu pasang seperti biasa (izinkan instalasi dari sumber browser/file manager jika diminta Android).

## Catatan Tambahan (Opsional)

- **Keystore Permanen:** Secara default, workflow otomatis membuatkan kunci penandatangan sementara agar APK langsung bisa diinstal. Jika Anda ingin pembaruan APK ke depan bisa menimpa versi lama tanpa uninstall dulu, simpan keystore Android Anda di **GitHub Secrets** (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_PASSWORD`, `ANDROID_KEY_ALIAS`).
- **Tampilan Full-Screen Penuh (Tanpa Bar Chrome di Atas):** Salin nilai **SHA-256 Fingerprint** yang tampil pada ringkasan hasil workflow GitHub Actions, lalu masukkan ke environment variable `TWA_ASSETLINKS_SHA256` pada server aplikasi web Anda.
