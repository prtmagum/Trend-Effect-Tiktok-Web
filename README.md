# TrendFX Studio — Efek Gestur Ala iPhone & TikTok (Versi Web)

Aplikasi web real-time untuk membuat **efek gestur tangan ala iPhone FaceTime Reactions / tren TikTok** langsung di browser **HP Android, iPhone, maupun Laptop** — 100% *client-side* (MediaPipe Web + Canvas 2D), lengkap dengan **musik latar**, mode **Portrait 9:16 & Landscape 16:9**, **Laser Disko di belakang tubuh**, dan **Rekam Video + Musik**.

---

## Fitur Utama

- **Default Portrait `9:16` (TikTok) + Pilihan Landscape `16:9`** (otomatis *crop* rapi, tidak gepeng).
- **Musik Latar Otomatis:** Saat klik **Mulai Kamera & Musik**, musik tren langsung berputar lengkap dengan tombol Play/Pause, Ulang, Volume, Loop, dan animasi equalizer.
- **Laser Disko di Belakang Orang:** Memakai MediaPipe Web Selfie Segmenter (aktif khusus mode Laser Disko) + efek *neon rim-light* di pinggir rambut & bahu.
- **Rekam Video + Musik:** Simpan hasil video beserta efek dan musik langsung dari browser.
- **Siap Deploy Gratis di Vercel** & **Bisa Dijalankan 100% dari HP Android (Tanpa Laptop & Tanpa Root)**.

---

## Daftar Gestur 2 Tangan

Tahan gestur dengan **2 tangan** sekitar **0.3 detik** sampai efek aktif:

| Gestur (2 Tangan) | Efek | Pintasan Keyboard |
| :--- | :--- | :---: |
| **2 Jempol ke Bawah** | Hujan Badai + Awan Mendung + Petir Halus | `1` |
| **Tangan Bentuk Love** | Hati 3D Glossy Melayang dari Tengah Tangan | `2` |
| **2 Tangan Rock (`\m/`)** | Laser Disko Neon *(di belakang tubuh)* | `3` |
| **2 Jempol ke Atas** *(Bonus)* | Kembang Api (*Fireworks*) | `4` |
| **2 Tangan Peace (`V`)** *(Bonus)* | Konfeti 3D (*Confetti*) | `5` |

---

## Cara Menjalankan 100% dari HP Android (Via `localhost` Termux, Tanpa Laptop & Tanpa Root)

1. Install **Termux** dari **F-Droid** atau **GitHub (`termux/termux-app`)** *(jangan pakai versi Play Store)*.
2. Buka Termux, jalankan perintah berikut:
   ```bash
   pkg update -y && pkg install -y git python
   git clone https://github.com/prtmagum/Trend-Effect-Tiktok-Web.git
   cd Trend-Effect-Tiktok-Web
   python -m http.server 4173
   ```
3. Buka **Chrome di HP**, ketik alamat:
   ```text
   http://localhost:4173
   ```
   *(Chrome otomatis mengizinkan kamera di `localhost` tanpa HTTPS.)*
4. Klik **Mulai Kamera & Musik** → izinkan akses kamera → selesai!

> **Tips:** Setelah selesai bermain, kembali ke Termux lalu tekan `Ctrl + C` untuk menghentikan server lokal.

---

## Cara Deploy Gratis ke Vercel (Bisa dari HP atau Laptop)

1. Buka **[vercel.com](https://vercel.com)** dan login dengan akun GitHub kamu.
2. Klik **Add New… → Project**, lalu pilih repo **`Trend-Effect-Tiktok-Web`**.
3. Langsung klik **Deploy** *(tidak perlu ubah pengaturan apa pun)*.
4. Tunggu ~15 detik, lalu buka link `https://<nama-project>.vercel.app` di Chrome / Safari HP maupun Laptop!

---

## Cara Menjalankan di Laptop (Lokal)

```bash
git clone https://github.com/prtmagum/Trend-Effect-Tiktok-Web.git
cd Trend-Effect-Tiktok-Web
python3 -m http.server 4173
```
Buka `http://localhost:4173` di browser.
