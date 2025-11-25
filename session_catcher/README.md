# TikTok Affiliate Credential Capture Extension

Chrome extension untuk **capture credentials** dari TikTok Affiliate (Tokopedia) secara otomatis.

## 🎯 Fitur

- ✅ **Auto-capture credentials** dari request ke: `https://affiliate-id.tokopedia.com/api/v1/oec/affiliate/creator/marketplace/find`
- 🔄 **Auto-sync** ke Laravel backend setiap 1 detik
- 🍪 **Capture cookies lengkap** termasuk msToken, X-Bogus, X-Gnarly
- 📊 Badge notifikasi saat credentials ter-capture
- ⏱️ Timestamp untuk tracking freshness

## ⚠️ PENTING: Cara Mendapatkan Fresh Credentials

**Credentials TikTok hanya valid 1-2 jam!** Ikuti langkah berikut:

1. **Install Extension** (ikuti petunjuk instalasi di bawah)
2. **Buka TikTok Affiliate**: `https://affiliate-id.tokopedia.com/connection/creator?shop_region=ID`
3. **Login** dengan akun seller Anda
4. **Klik "Temukan kreator"** di sidebar
5. **Tunggu halaman load** - Extension akan auto-capture!
6. Badge extension akan berubah menjadi **✓✓** (biru) = Sukses sync ke Laravel

## 📦 Instalasi

### Cara 1: Load Unpacked (Development)

1. Buka Chrome dan ketik di address bar: `chrome://extensions/`
2. Aktifkan **Developer mode** (toggle di pojok kanan atas)
3. Klik tombol **Load unpacked**
4. Pilih folder `extension` dari project ini
5. Extension siap digunakan!

### Cara 2: Manual Install

1. Download atau clone repository ini
2. Buka Chrome
3. Navigasi ke `chrome://extensions/`
4. Enable "Developer mode"
5. Klik "Load unpacked" dan pilih folder `extension`

## 🚀 Cara Penggunaan

1. Setelah extension terinstal, icon akan muncul di toolbar Chrome
2. Buka website yang ingin Anda monitor
3. Klik icon extension untuk melihat status deteksi
4. Jika website melakukan request ke URL target:
   - Badge hijau (✓) akan muncul di icon
   - Popup akan menampilkan "✅ Terdeteksi!"
   - Daftar semua request akan ditampilkan dengan timestamp

## 📁 Struktur File

```
extension/
├── manifest.json          # Konfigurasi extension
├── background.js          # Service worker untuk monitoring requests
├── popup.html            # UI popup extension
├── popup.js              # Logic untuk popup
├── icons/                # Folder icons
│   └── icon.svg          # Icon extension (SVG)
└── README.md             # Dokumentasi
```

## 🛠️ Teknologi

- **Manifest V3** - Chrome Extension versi terbaru
- **Web Request API** - Untuk monitoring network requests
- **Chrome Storage API** - Untuk menyimpan data deteksi
- **Service Worker** - Background script yang efisien

## 🔒 Permissions

Extension ini memerlukan permission berikut:
- `webRequest` - Untuk mendeteksi network requests
- `storage` - Untuk menyimpan data deteksi
- `activeTab` - Untuk mengakses informasi tab aktif
- `<all_urls>` - Untuk monitoring semua website

## 📝 Catatan

- Extension akan reset deteksi setiap kali halaman di-refresh
- Data deteksi akan dihapus ketika tab ditutup
- Badge hijau hanya muncul pada tab yang terdeteksi melakukan request

## 🎨 Customisasi

### Mengubah URL Target

Edit file `background.js` dan ubah konstanta `TARGET_URL`:

```javascript
const TARGET_URL = 'https://your-custom-url.com/api/endpoint';
```

### Mengubah Icon

Anda bisa mengganti icon dengan format PNG:
1. Siapkan icon dalam 3 ukuran: 16x16, 48x48, 128x128 pixel
2. Simpan di folder `icons/` dengan nama `icon16.png`, `icon48.png`, `icon128.png`
3. Icon SVG bisa dikonversi ke PNG menggunakan tool online seperti [CloudConvert](https://cloudconvert.com/svg-to-png)

## 🐛 Troubleshooting

**Extension tidak mendeteksi request:**
- Pastikan website benar-benar melakukan request ke URL target
- Buka DevTools (F12) → Network tab untuk memverifikasi
- Refresh halaman setelah extension diinstall

**Badge tidak muncul:**
- Cek Console di background service worker (chrome://extensions → Details → Inspect views: service worker)
- Pastikan tidak ada error di console

## 📄 Lisensi

MIT License - Bebas digunakan dan dimodifikasi.

## 👨‍💻 Development

Untuk development, Anda bisa:
1. Edit file-file extension
2. Kembali ke `chrome://extensions/`
3. Klik tombol reload (⟳) pada extension card
4. Test perubahan Anda

## 🤝 Kontribusi

Kontribusi sangat diterima! Silakan buat pull request atau laporkan issue jika menemukan bug.
