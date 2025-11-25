# Kalodata Creator Contact Scraper

Chrome Extension untuk mengekstrak semua data contact creator dari Kalodata.

## Fitur

- ✅ Scraping otomatis dengan pagination
- ✅ Support multiple regions (US, VN, ID, SG, TH, MY, PH, GB, JP)
- ✅ Real-time progress indicator
- ✅ Export ke JSON format
- ✅ Rate limiting untuk menghindari ban
- ✅ Session management otomatis

## Instalasi

1. Buka Chrome dan ketik `chrome://extensions/` di address bar
2. Enable "Developer mode" di pojok kanan atas
3. Klik "Load unpacked"
4. Pilih folder `/clone` dari extension ini
5. Extension siap digunakan!

## Cara Penggunaan

1. **Login ke Kalodata**
   - Buka https://www.kalodata.com/login
   - Login dengan akun Anda
   - Pastikan sudah masuk ke dashboard

2. **Buka Extension**
   - Klik icon extension di toolbar Chrome
   - Akan muncul popup scraper

3. **Konfigurasi**
   - **Items per page**: Jumlah data per halaman (default: 20)
   - **Max pages**: Maksimal halaman yang diambil (0 = semua)
   - **Region**: Pilih region yang ingin di-scrape

4. **Start Scraping**
   - Klik tombol "Start Scraping"
   - Tunggu proses selesai (progress bar akan update)
   - Lihat hasil real-time di panel results

5. **Export Data**
   - Setelah selesai, klik "Export to JSON"
   - File akan terdownload otomatis
   - Format nama: `kalodata-creators-[REGION]-[TIMESTAMP].json`

## Data yang Diambil

Extension ini mengambil data berikut untuk setiap creator:

```json
{
  "exportDate": "2025-11-21T...",
  "totalCreators": 1234,
  "region": "US",
  "creators": [
    {
      "expertId": "123456789",
      "expertName": "Creator Name",
      "expertNickName": "@username",
      "fansCount": 50000,
      "videoCount": 150,
      "avgViews": 10000,
      "gmv": 50000,
      "salesCount": 500,
      "email": "creator@email.com",
      "phone": "+1234567890",
      "whatsapp": "+1234567890",
      "instagram": "@handle",
      "youtube": "channel_id",
      "tiktok": "@handle"
    }
  ]
}
```

## Catatan Penting

⚠️ **Rate Limiting**: Extension menggunakan delay 500ms antar request untuk menghindari rate limit dari server.

⚠️ **Session**: Pastikan Anda sudah login ke Kalodata sebelum menjalankan scraper.

⚠️ **Region**: Data yang diambil sesuai dengan region yang dipilih. Region berbeda akan memberikan data creator yang berbeda.

⚠️ **Ethics**: Extension ini dibuat untuk tujuan pembelajaran. Gunakan dengan bijak dan sesuai Terms of Service Kalodata.

## Troubleshooting

### "Please login to Kalodata first"
- Buka tab baru ke https://www.kalodata.com
- Login dengan akun Anda
- Refresh extension popup

### "Failed to fetch data from API"
- Cek koneksi internet
- Pastikan session masih valid
- Coba logout dan login ulang

### Progress terhenti
- Refresh extension popup
- Mulai ulang scraping
- Kurangi "Items per page"

## API Endpoints yang Digunakan

- `POST /api/v1/tt/expert/info/list` - Mendapatkan list creator
- `POST /api/v1/tt/expert/detail` - Mendapatkan detail creator

## Lisensi

MIT License - Gunakan dengan bijak!

## Author

Created for educational purposes - Understanding how data scraping works.
