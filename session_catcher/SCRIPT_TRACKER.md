# 🔍 Script Execution Tracker

## Fungsi
**Menemukan script JavaScript yang meng-execute URL ByteOversea (TikTok anti-bot)**

## Cara Kerja

### 1. Web Request Interceptor
- Menangkap semua request ke `*.byteoversea.com`
- Extract `msToken`, `X-Bogus`, `X-Gnarly` dari URL
- Track initiator dan request details

### 2. Fetch/XHR Override  
Content script meng-override `fetch()` dan `XMLHttpRequest` di page context:
```javascript
window.fetch = function(...args) {
  // Capture stack trace ASLI dari page
  // Ketahuan function mana yang manggil
}
```

### 3. Stack Trace Analysis
Otomatis extract:
- **Script URL** - File JS yang execute request
- **Line Number** - Baris kode yang manggil
- **Function Name** - Nama function yang execute

## Output

Popup menampilkan:
```
🔍 Script Execution Tracker
├─ 14:30:45 - BYTEOVERSEA_FETCH
├─ https://mssdk-sg.byteoversea.com/web/report?msToken=...
├─ Script: https://example.com/static/js/main.abc123.js
├─ Line: 4528
├─ Function: sendAnalytics
└─ [📜 View Stack Trace] [📄 View Source]
```

## Menggunakan

1. Load extension
2. Open website TikTok/Tokopedia
3. Extension otomatis inject interceptor
4. Click extension icon
5. Lihat "🔍 Script Execution Tracker"
6. Click **"View Source"** untuk lihat kode script
7. Click **"View Stack Trace"** untuk lihat call chain

## Console Output

```
🎯 FETCH CALL DETECTED
├─ URL: https://mssdk-sg.byteoversea.com/web/report?...
└─ Stack Trace:
    at sendAnalytics (main.js:4528:12)
    at trackEvent (analytics.js:234:5)
    at onClick (button.js:45:3)
```

## API

```javascript
// Get tracked scripts
chrome.runtime.sendMessage({ action: 'getUrlLogs' }, (res) => {
  res.logs.forEach(log => {
    console.log('Script:', log.scriptUrl);
    console.log('Line:', log.lineNumber);
    console.log('Stack:', log.stackTrace);
  });
});

// Get script source code
chrome.runtime.sendMessage({ 
  action: 'getScriptSource',
  scriptUrl: 'https://example.com/app.js'
}, (res) => {
  console.log(res.sourceCode);
});
```

## Keuntungan

✅ **Tahu persis script mana yang generate anti-bot params**  
✅ **Bisa reverse engineer function generator**  
✅ **View source code langsung dari extension**  
✅ **Stack trace lengkap untuk debugging**

---

**Sekarang bisa cari function yang generate `msToken`, `X-Bogus`, dan `X-Gnarly`!**
