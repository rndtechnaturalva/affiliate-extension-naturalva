import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

globalThis.Pusher = Pusher;

const echo = new Echo({
    broadcaster: 'reverb',
    key: 'l7kwzfelptgaylzih9sx',
    wsHost: 'localhost',
    wsPort: 8080,
    wssPort: 8080,
    forceTLS: false,
    enabledTransports: ['ws', 'wss'],
});

// Monitor connection status
let wsConnectionStatus = 'disconnected';

echo.connector.pusher.connection.bind('state_change', (states) => {
    console.log('🔌 WebSocket state change:', states.current);
    wsConnectionStatus = states.current;
});

echo.connector.pusher.connection.bind('connected', () => {
    console.log('✅ WebSocket connected');
    wsConnectionStatus = 'connected';
});

echo.connector.pusher.connection.bind('disconnected', () => {
    console.log('❌ WebSocket disconnected');
    wsConnectionStatus = 'disconnected';
});

// Keep track of subscribed shops to avoid duplicates
const subscribedShops = new Set();

// Function to subscribe to a specific shop channel
function subscribeToShopChannel(shopId) {
    if (!shopId || subscribedShops.has(shopId)) return;
    
    console.log(`🔌 Subscribing to scraper channel for shop: ${shopId}`);
    
    echo.channel(`scraper.${shopId}`)
        .listen('ScrapeRequested', (e) => {
            console.log(`🔔 Scrape requested for shop ${shopId}:`, e);
            handleScrapeRequest(e.data, shopId);
        });
        
    subscribedShops.add(shopId);
}

async function handleScrapeRequest(requestData, targetShopId) {
    console.log(`🚀 Handling scrape request for shop ${targetShopId}:`, requestData);
    
    // Find tab with matching shop_id
    let targetTabId = null;
    
    // 1. Check detectedTabs cache first
    for (const [tabId, data] of Object.entries(detectedTabs)) {
        try {
            const url = new URL(data.url);
            const params = Object.fromEntries(url.searchParams);
            const shopId = params.shop_id || params.oec_seller_id;
            
            if (shopId === targetShopId) {
                targetTabId = parseInt(tabId);
                console.log(`✅ Found matching tab in cache: ${targetTabId}`);
                break;
            }
        } catch (e) {
            console.error('Error parsing URL in detectedTabs:', e);
        }
    }
    
    // 2. If not found in cache, query active tabs and check their URLs
    if (!targetTabId) {
        console.log('⚠️ Tab not found in cache, querying active tabs...');
        const tabs = await chrome.tabs.query({ 
            url: 'https://affiliate-id.tokopedia.com/*' 
        });
        
        for (const tab of tabs) {
            try {
                const url = new URL(tab.url);
                const params = Object.fromEntries(url.searchParams);
                const shopId = params.shop_id || params.oec_seller_id;
                
                if (shopId === targetShopId) {
                    targetTabId = tab.id;
                    console.log(`✅ Found matching active tab: ${targetTabId}`);
                    break;
                }
            } catch (e) {
                // Ignore invalid URLs
            }
        }
    }
    
    if (!targetTabId) {
        console.error(`❌ No active tab found for shop_id: ${targetShopId}`);
        return;
    }
    
    console.log('📋 Using tab for scraping:', targetTabId);
    
    // Reuse existing scraping logic
    try {
        await startPaginationScraping(targetTabId, requestData);
    } catch (error) {
        console.error('❌ Scrape execution failed:', error);
    }
}

// URL yang akan dideteksi
const TARGET_URLS = [
  'https://affiliate-id.tokopedia.com/api_sens/v1/affiliate/cmp/contact',
  'https://affiliate-id.tokopedia.com/api/v1/insights/affiliate/creator/search/suggestions'
];

const LARAVEL_SYNC_ENDPOINT = 'http://localhost:8000/api/credentials/sync';
const LARAVEL_API_DATA_ENDPOINT = 'http://localhost:8000/api/tiktok/data';
const AUTO_SYNC_INTERVAL_MS = 60000; // 1 minute debounce for credential sync
const AUTO_FETCH_INTERVAL_MS = 300000; // 5 minutes for API data polling
const MAX_CONSECUTIVE_SYNC_ERRORS = 5;
const MAX_CONSECUTIVE_API_ERRORS = 5;

// API endpoints yang akan di-intercept dan fetch
const API_ENDPOINTS = {
  contact: 'https://affiliate-id.tokopedia.com/api_sens/v1/affiliate/cmp/contact',
  filterList: 'https://affiliate-id.tokopedia.com/api/v2/insights/affiliate/seller/creator/filter_list',
  creatorFind: 'https://affiliate-id.tokopedia.com/api/v1/oec/affiliate/creator/marketplace/find'
};

// Menyimpan status deteksi per tab
let detectedTabs = {};

// Storage untuk hasil scraping
let scrapingResults = {};
let scrapingProgress = {};

// Timer untuk auto-sync dan auto-fetch
let autoSyncInterval = null;
let autoFetchInterval = null;
let lastSyncData = null;
let consecutiveSyncErrors = 0;
let consecutiveApiSyncErrors = 0;

// Load data dari storage saat extension start
chrome.storage.local.get(null, (items) => {
  console.log('Extension loaded, data from storage:', items);
  // Restore detectedTabs dari storage
  for (let key in items) {
    if (!isNaN(key)) { // Cek apakah key adalah tabId (number)
      detectedTabs[key] = items[key];
    }
  }
  
  // Start auto-sync timer (1 menit = 60000ms)
  startAutoSync();
});

// Listener untuk mendeteksi network requests dan payload
chrome.webRequest.onBeforeRequest.addListener(
  function(details) {
    const tabId = details.tabId;
    
    // Ignore requests from extension itself or invalid tabIds
    if (tabId < 0) return { cancel: false };
    
    console.log('Request detected:', details.url);
    
    // Cek apakah URL cocok dengan salah satu target URLs
    const urlWithoutProtocol = details.url.replace(/^https?:\/\//, '');
    const isTargetUrl = TARGET_URLS.some(targetUrl => {
      const targetWithoutProtocol = targetUrl.replace(/^https?:\/\//, '');
      return urlWithoutProtocol.startsWith(targetWithoutProtocol);
    });
    
    if (isTargetUrl) {
      console.log('✅ Tokopedia Affiliate URL terdeteksi!', details);
      
      // Parse request body/payload
      let requestPayload = null;
      if (details.requestBody) {
        if (details.requestBody.raw) {
          // Binary data
          try {
            const decoder = new TextDecoder('utf-8');
            const bodyText = decoder.decode(details.requestBody.raw[0].bytes);
            requestPayload = bodyText;
          } catch (e) {
            requestPayload = 'Binary data';
          }
        } else if (details.requestBody.formData) {
          // Form data
          requestPayload = details.requestBody.formData;
        }
      }
      
      // Simpan informasi deteksi (hanya yang terbaru)
      detectedTabs[tabId] = {
        url: details.url,
        timestamp: new Date().toISOString(),
        method: details.method,
        type: details.type,
        requestPayload: requestPayload,
        headers: null // Will be filled by onSendHeaders
      };
      
      console.log('📦 Captured request data:', detectedTabs[tabId]);
      
      // Update badge untuk menunjukkan deteksi
      chrome.action.setBadgeText({
        text: '✓',
        tabId: tabId
      });
      
      chrome.action.setBadgeBackgroundColor({
        color: '#4CAF50',
        tabId: tabId
      });
      
      // Simpan ke storage
      chrome.storage.local.set({ [tabId]: detectedTabs[tabId] }, () => {
        console.log('✅ Saved to storage:', tabId, detectedTabs[tabId]);
      });
    }
    
    return { cancel: false };
  },
  { urls: ["<all_urls>"] },
  ["requestBody"]
);

// Listener untuk menangkap headers (termasuk cookie)
chrome.webRequest.onSendHeaders.addListener(
  function(details) {
    const tabId = details.tabId;
    
    if (tabId < 0) return;
    
    // Cek apakah URL cocok dengan salah satu target URLs
    const urlWithoutProtocol = details.url.replace(/^https?:\/\//, '');
    const isTargetUrl = TARGET_URLS.some(targetUrl => {
      const targetWithoutProtocol = targetUrl.replace(/^https?:\/\//, '');
      return urlWithoutProtocol.startsWith(targetWithoutProtocol);
    });
    
    if (isTargetUrl && detectedTabs[tabId]) {
      // Update headers di detectedTabs
      detectedTabs[tabId].headers = details.requestHeaders;
      
      console.log('✅ Headers captured:', details.requestHeaders);
      
      // Update storage
      chrome.storage.local.set({ [tabId]: detectedTabs[tabId] }, () => {
        console.log('✅ Headers saved to storage');
        
        // Auto-sync ke Laravel backend
        syncCredentialsToLaravel(tabId);
      });
    }
  },
  { urls: ["<all_urls>"] },
  ["requestHeaders", "extraHeaders"]
);

// Fungsi helper untuk send sync request
async function sendSyncRequest(syncData) {
  console.log('📤 Syncing to Laravel:', syncData);
  
  try {
    const response = await fetch(LARAVEL_SYNC_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(syncData)
    });
    
    if (response.ok) {
      const result = await response.json();
      console.log('✅ Sync successful:', result);
      return result;
    } else {
      const errorText = await response.text();
      console.error('❌ Sync failed:', response.status, errorText);
      return null;
    }
  } catch (error) {
    console.error('❌ Sync error:', error);
    return null;
  }
}

// Fungsi untuk sync credentials ke Laravel
async function syncCredentialsToLaravel(tabId) {
  const requestData = detectedTabs[tabId];
  
  if (!requestData || !requestData.headers) {
    console.warn('⚠️ No data to sync for tab:', tabId);
    return;
  }
  
  if (consecutiveSyncErrors >= MAX_CONSECUTIVE_SYNC_ERRORS) {
    console.warn('⏸️ Sync paused due to repeated failures. Wait for manual capture before retrying.');
    return;
  }
  
  try {
    // Parse URL untuk extract query parameters
    const url = new URL(requestData.url);
    const params = Object.fromEntries(url.searchParams);
    
    // Extract cookie dari headers
    const headers = requestData.headers || [];
    const cookieHeader = headers.find(h => h.name.toLowerCase() === 'cookie');
    const cookieString = cookieHeader ? cookieHeader.value : '';
    
    // Prepare data untuk dikirim ke Laravel - INCLUDE SEMUA PARAMETER WAJIB
    const syncData = {
      creator_oecuid: params.creator_oecuid || '',
      shop_id: params.shop_id || params.oec_seller_id || '',
      shop_region: params.shop_region || 'ID',
      msToken: params.msToken || '',
      x_bogus: params['X-Bogus'] || '',
      x_gnarly: params['X-Gnarly'] || '',
      fp: params.fp || '',
      cookies: cookieString,
      url: requestData.url,
      page_url: null, // Will be filled by getCurrentPageUrl
      captured_at: requestData.timestamp || new Date().toISOString(),
      metadata: {
        aid: params.aid || '4331',
        app_name: params.app_name || 'i18n_ecom_alliance',
        device_platform: params.device_platform || 'web',
        user_language: params.user_language || 'id-ID',
        timezone_name: params.timezone_name || 'Asia/Jakarta',
        browser_version: params.browser_version || '',
        screen_width: params.screen_width || '1280',
        screen_height: params.screen_height || '800',
        browser_language: params.browser_language || 'en-US',
        browser_platform: params.browser_platform || 'Win32',
      }
    };

    // Subscribe to shop-specific channel if shop_id is present
    if (syncData.shop_id) {
      subscribeToShopChannel(syncData.shop_id);
    }

    const requiredFields = {
      shop_id: syncData.shop_id,
      msToken: syncData.msToken,
      x_bogus: syncData.x_bogus,
      cookies: syncData.cookies,
    };
    const missingFields = Object.entries(requiredFields)
      .filter(([, value]) => !value)
      .map(([key]) => key);
    if (missingFields.length > 0) {
      console.warn('⚠️ Skipping sync, required fields missing:', missingFields);
      return;
    }
    
    // Get current page URL from tab
    chrome.tabs.get(tabId, (tab) => {
      if (tab && tab.url) {
        syncData.page_url = tab.url;
        console.log('📍 Captured from page:', tab.url);
      }
      
      // Send to Laravel backend
      sendSyncRequest(syncData).then((result) => {
        if (result) {
          lastSyncData = { ...syncData };
          consecutiveSyncErrors = 0;
          chrome.action.setBadgeText({
            text: '✓✓',
            tabId: tabId
          });
          chrome.action.setBadgeBackgroundColor({
            color: '#2196F3',
            tabId: tabId
          });
        } else {
          consecutiveSyncErrors += 1;
          console.warn(`⚠️ Sync failed (${consecutiveSyncErrors}/${MAX_CONSECUTIVE_SYNC_ERRORS}).`);
        }
      });
    });
    
  } catch (error) {
    console.error('❌ Sync error:', error);
  }
}

// Fungsi untuk auto-sync setiap 1 menit
function startAutoSync() {
  // Hapus interval sebelumnya jika ada
  if (autoSyncInterval) {
    clearInterval(autoSyncInterval);
  }
  
  console.log(`⏰ Starting auto-sync every ${AUTO_SYNC_INTERVAL_MS / 1000} seconds`);
  
  autoSyncInterval = setInterval(async () => {
    console.log('🔄 Auto-sync triggered');
    if (consecutiveSyncErrors >= MAX_CONSECUTIVE_SYNC_ERRORS) {
      console.warn('⏸️ Auto-sync skipped due to repeated failures.');
      return;
    }
    
    // Cek apakah ada data terakhir yang bisa di-sync
    if (!lastSyncData) {
      // Coba ambil data dari detected tabs
      const tabIds = Object.keys(detectedTabs);
      if (tabIds.length > 0) {
        // Ambil tab terbaru
        const sortedTabs = tabIds.sort((a, b) => {
          const timeA = new Date(detectedTabs[a].timestamp).getTime();
          const timeB = new Date(detectedTabs[b].timestamp).getTime();
          return timeB - timeA;
        });
        
        const latestTabId = sortedTabs[0];
        console.log('📋 Using latest detected tab:', latestTabId);
        await syncCredentialsToLaravel(latestTabId);
      } else {
        console.log('⚠️ No data available for auto-sync');
      }
    } else {
      console.log('📤 Re-syncing last captured data');
      try {
        const syncData = {
          ...lastSyncData,
          captured_at: new Date().toISOString()
        };
        const result = await sendSyncRequest(syncData);
        if (result) {
          consecutiveSyncErrors = 0;
          console.log('✅ Auto-sync successful:', result);
        } else {
          consecutiveSyncErrors += 1;
          console.warn(`⚠️ Auto-sync failed (${consecutiveSyncErrors}/${MAX_CONSECUTIVE_SYNC_ERRORS}).`);
        }
      } catch (error) {
        consecutiveSyncErrors += 1;
        console.error('❌ Auto-sync error:', error);
      }
    }
  }, AUTO_SYNC_INTERVAL_MS);
}

// Bersihkan data ketika tab ditutup
chrome.tabs.onRemoved.addListener((tabId) => {
  delete detectedTabs[tabId];
  chrome.storage.local.remove(tabId.toString());
});

// Reset badge ketika tab diupdate (navigasi baru)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'loading' && changeInfo.url) {
    // Reset hanya jika URL berubah (bukan refresh)
    console.log('Tab updated:', tabId, changeInfo);
    delete detectedTabs[tabId];
    chrome.action.setBadgeText({ text: '', tabId: tabId });
    chrome.storage.local.remove(tabId.toString());
  }
});

// Restore badge saat service worker restart
chrome.tabs.query({}, (tabs) => {
  tabs.forEach(tab => {
    if (detectedTabs[tab.id] && detectedTabs[tab.id].length > 0) {
      chrome.action.setBadgeText({ text: '✓', tabId: tab.id });
      chrome.action.setBadgeBackgroundColor({ color: '#4CAF50', tabId: tab.id });
    }
  });
});

// Listener untuk komunikasi dengan popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getWebSocketStatus') {
    sendResponse({ 
      status: wsConnectionStatus, 
      socketId: echo.socketId(),
      subscribedShops: Array.from(subscribedShops)
    });
    return true;
  }

  if (request.action === 'getDetectionStatus') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs[0]?.id;
      
      // First check current tab
      if (tabId && detectedTabs[tabId]) {
        sendResponse({ 
          detected: true, 
          request: detectedTabs[tabId] 
        });
      } else {
        // If not found in current tab, return most recent detection from any tab
        const allDetections = Object.values(detectedTabs);
        if (allDetections.length > 0) {
          // Sort by timestamp and get the latest
          const latest = allDetections.sort((a, b) => 
            new Date(b.timestamp) - new Date(a.timestamp)
          )[0];
          sendResponse({ 
            detected: true, 
            request: latest 
          });
        } else {
          sendResponse({ detected: false, request: null });
        }
      }
    });
    return true; // Menandakan response asinkron
  }
  
  if (request.action === 'startScraping') {
    console.log('📥 Received startScraping request');
    const { requestData } = request;
    console.log('📦 Request data:', requestData);
    
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs[0]?.id;
      console.log('🔖 Current tab ID:', tabId);
      
      if (tabId) {
        // Inisialisasi progress
        scrapingProgress[tabId] = {
          status: 'running',
          currentPage: 0,
          totalItems: 0,
          error: null
        };
        
        console.log('🚀 Injecting scraper script into page...');
        
        // Inject script ke page untuk bypass CORS
        chrome.scripting.executeScript({
          target: { tabId: tabId },
          func: performScrapingInPage,
          args: [requestData]
        }, (results) => {
          if (chrome.runtime.lastError) {
            console.error('❌ Script injection failed:', chrome.runtime.lastError);
            scrapingProgress[tabId] = {
              status: 'error',
              currentPage: 0,
              totalItems: 0,
              error: chrome.runtime.lastError.message
            };
            sendResponse({ success: false, error: chrome.runtime.lastError.message });
          } else if (results && results[0] && results[0].result) {
            const result = results[0].result;
            if (result.success) {
              scrapingResults[tabId] = result.data;
              scrapingProgress[tabId] = {
                status: 'completed',
                currentPage: result.totalPages,
                totalItems: result.data.length,
                error: null
              };
              console.log('✅ Scraping completed:', result.data.length, 'items');
              sendResponse({ success: true });
            } else {
              scrapingProgress[tabId] = {
                status: 'error',
                currentPage: 0,
                totalItems: 0,
                error: result.error
              };
              sendResponse({ success: false, error: result.error });
            }
          }
        });
      } else {
        console.error('❌ No tab ID found');
        sendResponse({ success: false, error: 'No active tab' });
      }
    });
    return true; // Async response
  }
  
  if (request.action === 'getScrapingProgress') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs[0]?.id;
      const progress = scrapingProgress[tabId] || { status: 'idle' };
      sendResponse(progress);
    });
    return true;
  }
  
  if (request.action === 'downloadResults') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs[0]?.id;
      const results = scrapingResults[tabId] || [];
      
      if (results.length > 0) {
        sendResponse({ success: true, data: results });
      } else {
        sendResponse({ success: false, error: 'No data available' });
      }
    });
    return true;
  }
});

// Fungsi untuk melakukan pagination scraping
async function startPaginationScraping(tabId, initialRequestData) {
  console.log('🚀 Starting pagination scraping for tab:', tabId);
  console.log('📦 Initial request data:', initialRequestData);
  
  try {
    // Parse payload dari request awal
    let requestPayload;
    try {
      requestPayload = JSON.parse(initialRequestData.requestPayload);
      console.log('✅ Parsed payload:', requestPayload);
    } catch (e) {
      console.error('❌ Failed to parse payload:', e);
      throw new Error('Failed to parse initial request payload: ' + e.message);
    }
    
    // Inisialisasi hasil
    scrapingResults[tabId] = [];
    
    // Ekstrak base configuration
    const baseUrl = initialRequestData.url;
    const headers = {};
    
    // Convert headers array ke object
    if (initialRequestData.headers && Array.isArray(initialRequestData.headers)) {
      initialRequestData.headers.forEach(header => {
        headers[header.name] = header.value;
      });
    }
    
    // Tambahkan content-type jika belum ada
    if (!headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    
    // Get cookies from the domain
    const domain = new URL(baseUrl).hostname;
    const cookies = await chrome.cookies.getAll({ domain: domain });
    const cookieString = cookies.map(c => `${c.name}=${c.value}`).join('; ');
    
    if (cookieString) {
      headers['Cookie'] = cookieString;
      console.log('🍪 Added cookies:', cookieString.substring(0, 100) + '...');
    } else {
      console.warn('⚠️ No cookies found for domain:', domain);
    }
    
    let hasMore = true;
    let currentPage = 1;
    let nextPagination = requestPayload.next_pagination || null;
    
    console.log('📄 Starting pagination loop...');
    
    // Loop through all pages
    while (hasMore) {
      // Update progress
      scrapingProgress[tabId] = {
        status: 'running',
        currentPage: currentPage,
        totalItems: scrapingResults[tabId].length,
        error: null
      };
      
      // Prepare payload for current page
      const currentPayload = {
        ...requestPayload,
        next_pagination: nextPagination
      };
      
      console.log(`📄 Fetching page ${currentPage}...`);
      console.log('🔗 URL:', baseUrl);
      console.log('📦 Payload:', JSON.stringify(currentPayload, null, 2));
      console.log('📋 Headers:', headers);
      
      // Make request with all headers including cookies
      let response;
      try {
        response = await fetch(baseUrl, {
          method: 'POST',
          headers: headers,
          body: JSON.stringify(currentPayload),
          credentials: 'omit' // Use explicit cookie header instead
        });
        
        console.log(`📥 Response status: ${response.status} ${response.statusText}`);
      } catch (fetchError) {
        console.error('❌ Fetch error:', fetchError);
        throw new Error(`Fetch failed: ${fetchError.message}`);
      }
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error(`❌ HTTP error! status: ${response.status}`, errorText);
        throw new Error(`HTTP error! status: ${response.status} - ${errorText.substring(0, 200)}`);
      }
      
      let data;
      try {
        data = await response.json();
        console.log(`✅ Page ${currentPage} response:`, data);
      } catch (jsonError) {
        console.error('❌ JSON parse error:', jsonError);
        throw new Error(`Failed to parse JSON: ${jsonError.message}`);
      }
      
      // Validate response structure
      if (!data.data) {
        console.error('❌ Response missing "data" property:', data);
        throw new Error('Invalid response structure: missing "data" property');
      }
      
      if (!data.data.creator_profile_list) {
        console.warn('⚠️ No creator_profile_list in response:', data.data);
        // Check if it's empty result or error
        if (data.code !== 0 && data.code !== '0') {
          console.error('❌ API returned error code:', data.code, data.message);
          throw new Error(`API error: ${data.message || 'Unknown error'}`);
        }
        // Empty result but valid response
        console.log('ℹ️ Empty results, stopping pagination');
        break;
      }
      
      // Add items to results
      const items = data.data.creator_profile_list;
      console.log(`📊 Received ${items.length} items`);
      
      if (items.length === 0) {
        console.log('⚠️ No items in this page, stopping');
        break;
      }
      
      scrapingResults[tabId].push(...items);
      console.log(`✅ Added ${items.length} items. Total so far: ${scrapingResults[tabId].length}`);
      
      // Check if there's more data
      const pagination = data.data.next_pagination;
      console.log('📊 Pagination info:', pagination);
      
      if (pagination && pagination.has_more === true) {
        hasMore = true;
        nextPagination = {
          has_more: pagination.has_more,
          next_page: pagination.next_page,
          search_key: pagination.search_key,
          next_item_cursor: pagination.next_item_cursor
        };
        currentPage++;
        
        console.log(`➡️ Moving to page ${currentPage}, cursor: ${pagination.next_item_cursor}`);
        
        // Add delay to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 500));
      } else {
        hasMore = false;
        console.log('🏁 No more pages, stopping pagination');
      }
    }
    
    // Mark as completed
    scrapingProgress[tabId] = {
      status: 'completed',
      currentPage: currentPage,
      totalItems: scrapingResults[tabId].length,
      error: null
    };
    
    console.log(`✅ Scraping completed! Total items: ${scrapingResults[tabId].length}`);
    
  } catch (error) {
    console.error('Scraping error:', error);
    scrapingProgress[tabId] = {
      status: 'error',
      currentPage: scrapingProgress[tabId]?.currentPage || 0,
      totalItems: scrapingResults[tabId]?.length || 0,
      error: error.message
    };
    throw error;
  }
}

// Fungsi yang akan dijalankan di context page (bypass CORS)
async function performScrapingInPage(requestData) {
  try {
    console.log('🚀 Starting scraping in page context');
    
    const baseUrl = requestData.url;
    const requestPayload = JSON.parse(requestData.requestPayload);
    
    const allResults = [];
    let hasMore = true;
    let currentPage = 1;
    let nextPagination = requestPayload.next_pagination || null;
    
    while (hasMore) {
      console.log(`📄 Fetching page ${currentPage}...`);
      
      const currentPayload = {
        ...requestPayload,
        next_pagination: nextPagination
      };
      
      // Fetch dari page context (punya akses cookie otomatis)
      const response = await fetch(baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(currentPayload),
        credentials: 'include' // Otomatis gunakan cookie dari page
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      console.log(`✅ Page ${currentPage}:`, data);
      
      // Validasi response
      if (!data.data || !data.data.creator_profile_list) {
        if (data.code && data.code !== 0) {
          throw new Error(`API Error ${data.code}: ${data.message || 'Unknown error'}`);
        }
        console.log('ℹ️ No more data');
        break;
      }
      
      const items = data.data.creator_profile_list;
      if (items.length === 0) break;
      
      allResults.push(...items);
      console.log(`✅ Added ${items.length} items. Total: ${allResults.length}`);
      
      // Check pagination
      const pagination = data.data.next_pagination;
      if (pagination && pagination.has_more === true) {
        nextPagination = {
          has_more: pagination.has_more,
          next_page: pagination.next_page,
          search_key: pagination.search_key,
          next_item_cursor: pagination.next_item_cursor
        };
        currentPage++;
        
        // Delay untuk avoid rate limit
        await new Promise(resolve => setTimeout(resolve, 500));
      } else {
        hasMore = false;
      }
    }
    
    console.log(`✅ Scraping completed! Total: ${allResults.length} items`);
    
    return {
      success: true,
      data: allResults,
      totalPages: currentPage
    };
    
  } catch (error) {
    console.error('❌ Scraping error:', error);
    return {
      success: false,
      error: error.message,
      data: []
    };
  }
}

// ========== AUTO-FETCH API DATA ==========
// Fungsi untuk fetch API data dari TikTok dan kirim ke Laravel
async function autoFetchApiData() {
  console.log('🔄 Auto-fetch API data triggered');
  
  try {
    if (consecutiveApiSyncErrors >= MAX_CONSECUTIVE_API_ERRORS) {
      console.warn('⏸️ Auto-fetch paused due to repeated API sync failures.');
      return;
    }
    // Get all tabs with TikTok Affiliate open
    const tabs = await chrome.tabs.query({ 
      url: 'https://affiliate-id.tokopedia.com/*' 
    });
    
    if (tabs.length === 0) {
      console.log('⚠️ No TikTok Affiliate tabs found');
      return;
    }
    
    const tab = tabs[0];
    console.log('📋 Found TikTok tab:', tab.id, tab.url);
    
    // Inject script to fetch API data directly from page context
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: fetchApiDataFromPage
    }, (results) => {
      if (chrome.runtime.lastError) {
        console.error('❌ Script injection failed:', chrome.runtime.lastError);
        return;
      }
      
      if (results && results[0] && results[0].result) {
        const apiData = results[0].result;
        console.log('✅ API data fetched:', apiData);
        if (!apiData.success) {
          console.warn('⚠️ Skipping API sync due to missing data:', apiData.error);
          return;
        }
        // Send to Laravel
        sendApiDataToLaravel(apiData);
      }
    });
    
  } catch (error) {
    console.error('❌ Auto-fetch error:', error);
  }
}

// Function yang dijalankan di page context untuk fetch API
async function fetchApiDataFromPage() {
  try {
    console.log('🔄 Fetching API data from page context...');
    
    const results = {};
    
    // Get shop_id from URL or page
    const urlParams = new URLSearchParams(window.location.search);
    const shopId = urlParams.get('shop_id') || document.querySelector('[data-shop-id]')?.dataset?.shopId;
    
    if (!shopId) {
      return { success: false, error: 'Shop ID not found' };
    }
    
    // Build base query params from current page
    const baseParams = new URLSearchParams(window.location.search);
    const commonParams = {
      user_language: baseParams.get('user_language') || 'id-ID',
      aid: '4331',
      app_name: 'i18n_ecom_alliance',
      device_id: '0',
      device_platform: 'web',
      shop_region: baseParams.get('shop_region') || 'ID',
      oec_seller_id: shopId
    };
    
    // 1. Fetch Creator Filter List
    try {
      const filterListUrl = '/api/v2/insights/affiliate/seller/creator/filter_list?' + new URLSearchParams(commonParams).toString();
      const filterListPayload = {
        request: {
          requests: [{
            filter: {},
            list_control: {
              rules: [{ field: 'SELLER_CREATOR_FILTER_LIST_REVENUE', direction: 2 }],
              pagination: { size: 50, page: 0 }
            },
            stats_types: [1, 2, 3, 5, 24, 6, 20, 61, 51, 71, 37, 30, 40, 43, 36, 70, 34, 35, 32, 38, 60, 50, 21, 31, 22, 41, 23, 42, 10],
            time_descriptor: {
              start: new Date(new Date().setDate(1)).toISOString().split('T')[0],
              end: new Date().toISOString().split('T')[0],
              timezone_offset: 25200,
              scenario: 1,
              granularity: '',
              with_previous_period: false
            }
          }]
        },
        version: 2
      };
      
      const filterResponse = await fetch(filterListUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(filterListPayload),
        credentials: 'include'
      });
      
      if (filterResponse.ok) {
        results.filterList = await filterResponse.json();
        console.log('✅ Filter list fetched');
      }
    } catch (e) {
      console.error('Filter list error:', e);
    }
    
    // 2. Fetch Creator Find
    try {
      const creatorFindUrl = '/api/v1/oec/affiliate/creator/marketplace/find?' + new URLSearchParams(commonParams).toString();
      const creatorFindPayload = {
        filter: {},
        next_pagination: null
      };
      
      const creatorResponse = await fetch(creatorFindUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(creatorFindPayload),
        credentials: 'include'
      });
      
      if (creatorResponse.ok) {
        results.creatorFind = await creatorResponse.json();
        console.log('✅ Creator find fetched');
      }
    } catch (e) {
      console.error('Creator find error:', e);
    }
    
    return {
      success: true,
      data: results,
      shop_id: shopId,
      timestamp: new Date().toISOString()
    };
    
  } catch (error) {
    console.error('❌ Fetch error:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

// Send API data to Laravel
async function sendApiDataToLaravel(apiData) {
  if (!apiData || !apiData.success) {
    console.warn('⚠️ Invalid API data payload, skipping sync.');
    return;
  }
  if (!apiData.shop_id || !apiData.timestamp) {
    console.warn('⚠️ Missing shop_id or timestamp in API data payload.');
    return;
  }
  try {
    const response = await fetch(LARAVEL_API_DATA_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(apiData)
    });
    
    if (response.ok) {
      const result = await response.json();
      consecutiveApiSyncErrors = 0;
      console.log('✅ API data synced to Laravel:', result);
    } else {
      consecutiveApiSyncErrors += 1;
      console.error('❌ Failed to sync API data:', response.status);
    }
  } catch (error) {
    consecutiveApiSyncErrors += 1;
    console.error('❌ Laravel sync error:', error);
  }
}

// Start auto-fetch timer (setiap 5 menit)
function startAutoFetch() {
  if (autoFetchInterval) {
    clearInterval(autoFetchInterval);
  }
  
  console.log(`⏰ Starting auto-fetch every ${AUTO_FETCH_INTERVAL_MS / 1000} seconds`);
  
  autoFetchApiData();
  autoFetchInterval = setInterval(autoFetchApiData, AUTO_FETCH_INTERVAL_MS);
}

// Start auto-fetch when extension loads
startAutoFetch();

