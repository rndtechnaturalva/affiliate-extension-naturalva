# URL Execution Logging & Anti-Bot Parameter Guide

## Overview
Sistem logging komprehensif untuk melacak eksekusi URL dan mengekstrak parameter anti-bot dari ByteOversea (TikTok/Tokopedia).

## Fitur Utama

### 1. **URL Execution Logging**
Setiap kali URL diakses, sistem akan mencatat:
- ✅ Timestamp eksekusi
- ✅ URL lengkap & base URL
- ✅ Context/source pemanggilan
- ✅ Stack trace untuk debugging
- ✅ Semua parameter anti-bot (msToken, X-Bogus, X-Gnarly)

### 2. **Anti-Bot Parameter Tracking**
Sistem secara otomatis mengekstrak dan menyimpan:

#### **msToken** 
- Format: String random 128 karakter
- Contoh: `FNntD7sr3-7n6w4Ar_XqzGUmm7fu42xktLdYVPY50c8EU59TXk...`
- Expire: ~30 menit
- Status: ✅ Cached otomatis

#### **X-Bogus**
- Format: String 28 karakter alphanumeric
- Contoh: `DFSzswVo4snEuyUqCT3FqOVRr3Ea`
- Status: ✅ Cached otomatis

#### **X-Gnarly**
- Format: String panjang complex encoded
- Contoh: `M5-Z2Hijh9WDothejhld12joubYhXbK55wm6SBrbrdBGO...`
- Status: ⚠️ **MUST CAPTURE** - tidak bisa di-generate
- Penting: Parameter ini wajib diambil dari request asli

### 3. **Web Request Interception**
Extension secara otomatis menangkap semua request ke:
```
https://mssdk-sg.byteoversea.com/web/report?msToken=...&X-Bogus=...&X-Gnarly=...
```

Dan mencatat:
- Request ID
- Request Type & Method
- Tab ID & Frame ID
- Semua query parameters

## Cara Menggunakan

### Melihat Logs di Extension Popup

1. Buka extension popup
2. Scroll ke section **"🌐 URL Execution Logs"**
3. Lihat daftar URL yang sudah di-execute dengan parameter lengkap

### Menggunakan Console Logs

Setiap URL execution akan di-log ke console dengan format:
```javascript
🌐 URL Execution Log
⏰ Time: 14:30:45
📍 Context: Web Request Intercepted (ByteOversea Anti-Bot)
🔗 URL: https://mssdk-sg.byteoversea.com/web/report
🔑 Parameters: {
  msToken: "FNntD7sr3...",
  xBogus: "DFSzswVo4snEuyUqCT3FqOVRr3Ea",
  xGnarly: "M5-Z2Hijh9WD..."
}
📚 Stack: at logUrlExecution...
```

### Mendapatkan Parameter Anti-Bot via API

```javascript
// Dari popup.js atau content script
chrome.runtime.sendMessage({ action: 'getAntiBotParams' }, (response) => {
  console.log('msToken:', response.params.msToken);
  console.log('X-Bogus:', response.params.xBogus);
  console.log('X-Gnarly:', response.params.xGnarly);
  console.log('Last Updated:', response.params.lastUpdated);
});
```

### Generate Parameter (Testing Only)

⚠️ **WARNING**: Generated parameters mungkin tidak bekerja!

```javascript
chrome.runtime.sendMessage({ action: 'generateAntiBotParams' }, (response) => {
  if (response.success) {
    console.log('Generated params:', response.params);
  }
});
```

**Best Practice**: Selalu gunakan captured parameters dari request asli.

## API Messages

### 1. Get URL Logs
```javascript
chrome.runtime.sendMessage({ action: 'getUrlLogs' }, (response) => {
  // response.logs = array of log entries
  // response.totalLogs = total count
});
```

### 2. Get Anti-Bot Parameters
```javascript
chrome.runtime.sendMessage({ action: 'getAntiBotParams' }, (response) => {
  // response.params = { msToken, xBogus, xGnarly, lastUpdated }
  // response.isCached = boolean
});
```

### 3. Generate New Parameters
```javascript
chrome.runtime.sendMessage({ action: 'generateAntiBotParams' }, (response) => {
  // response.params = newly generated params
});
```

### 4. Clear Logs
```javascript
chrome.runtime.sendMessage({ action: 'clearLogs' }, (response) => {
  // All logs cleared
});
```

## Struktur Data

### Log Entry Structure
```javascript
{
  id: 1732181234567.123,
  timestamp: "2025-11-21T07:30:45.123Z",
  url: "https://mssdk-sg.byteoversea.com/web/report?msToken=...",
  baseUrl: "https://mssdk-sg.byteoversea.com/web/report",
  context: "Web Request Intercepted",
  parameters: {
    msToken: "FNntD7sr3-7n6w4Ar_XqzGUmm7fu42xktLdYVPY...",
    xBogus: "DFSzswVo4snEuyUqCT3FqOVRr3Ea",
    xGnarly: "M5-Z2Hijh9WDothejhld12joubYhXbK55wm6..."
  },
  stackTrace: "at logUrlExecution...\nat fetchWithAuth..."
}
```

### Cached Anti-Bot Params
```javascript
{
  msToken: "FNntD7sr3-7n6w4Ar_XqzGUmm...",
  xBogus: "DFSzswVo4snEuyUqCT3FqOVRr3Ea",
  xGnarly: "M5-Z2Hijh9WDothejhld12joub...",
  lastUpdated: "2025-11-21T07:30:45.123Z"
}
```

## Menggunakan untuk Bypass Anti-Bot

### Contoh: Fetch dengan Anti-Bot Parameters

```javascript
// 1. Dapatkan cached parameters
chrome.runtime.sendMessage({ action: 'getAntiBotParams' }, async (response) => {
  const params = response.params;
  
  if (!params.msToken || !params.xGnarly) {
    console.error('❌ Missing required anti-bot parameters!');
    return;
  }
  
  // 2. Build URL dengan parameters
  const targetUrl = new URL('https://api.example.com/data');
  targetUrl.searchParams.set('msToken', params.msToken);
  targetUrl.searchParams.set('X-Bogus', params.xBogus);
  targetUrl.searchParams.set('X-Gnarly', params.xGnarly);
  
  // 3. Fetch request
  const response = await fetch(targetUrl.toString(), {
    method: 'GET',
    headers: {
      'User-Agent': 'Mozilla/5.0...',
      'Referer': 'https://www.tokopedia.com/',
      // Add other required headers
    }
  });
  
  const data = await response.json();
  console.log('✅ Data fetched successfully:', data);
});
```

## Tips & Best Practices

### ✅ DO:
1. **Selalu gunakan captured parameters** dari request asli
2. **Check parameter expiry** - msToken expire dalam ~30 menit
3. **Monitor logs** untuk memastikan parameter ter-capture
4. **Refresh parameters** jika request gagal dengan error 403/401

### ❌ DON'T:
1. **Jangan generate X-Gnarly** - harus capture dari request asli
2. **Jangan hardcode parameters** - selalu dynamic
3. **Jangan share parameters** - tied to specific session/device
4. **Jangan ignore expiry time** - parameters memiliki TTL

## Troubleshooting

### Parameter tidak ter-capture?
1. Pastikan extension memiliki permission untuk `*.byteoversea.com`
2. Buka DevTools > Network tab
3. Cari request ke `mssdk-sg.byteoversea.com`
4. Refresh page untuk trigger request baru

### Request gagal dengan captured parameters?
1. Check apakah parameter sudah expire (> 30 menit)
2. Verify X-Gnarly ter-capture (bukan generated)
3. Check headers lain yang required (Cookie, User-Agent, etc)
4. Try capture parameters baru dengan refresh page

### Logs tidak muncul?
1. Check console untuk errors
2. Verify web request listener active: `✅ Web Request Listener registered`
3. Reload extension
4. Open DevTools > Console saat browsing

## URL ByteOversea yang Dilacak

Extension akan otomatis track semua request ke:
- `https://mssdk-sg.byteoversea.com/web/report`
- `https://*.byteoversea.com/*` (wildcard)

Dan extract parameters:
- `msToken`
- `X-Bogus` 
- `X-Gnarly`
- All other query parameters

## Console Commands

Untuk debugging di background service worker console:

```javascript
// View all logs
console.log(urlExecutionLogs);

// View cached params
console.log(cachedAntiBotParams);

// Manually log URL
logUrlExecution('https://example.com?test=123', {custom: 'data'}, 'Manual Test');

// Generate params
const params = generateAntiBotParams();
console.log(params);
```

## Performance

- Max logs stored: **100 entries**
- Auto-cleanup: Oldest logs removed when limit reached
- Memory usage: ~50KB for 100 logs
- Update interval: 2 seconds for popup display

## Security Notes

⚠️ **Anti-bot parameters are sensitive!**
- Do not log to external services
- Do not share in public repositories
- Parameters are session-specific
- Treat like API keys/tokens

---

**Last Updated**: November 21, 2025
**Version**: 2.0.0
