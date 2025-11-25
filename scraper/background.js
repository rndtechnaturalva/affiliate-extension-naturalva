// Background Service Worker - PERSIS seperti Kalodata asli

const API_BASE = 'https://kaloboost.proboost.ai';
const REGION_MAP = {
  'US': '美国',
  'VN': '越南', 
  'ID': '印度尼西亚',
  'SG': '新加坡',
  'TH': '泰国',
  'MY': '马来西亚',
  'PH': '菲律宾'
};

// Language map (dari H variable di Kalodata)
const LANGUAGE_MAP = {
  'zh': 'zh-CN',
  'en': 'en-US',
  'id': 'id-ID',
  'th': 'th-TH',
  'vie': 'vi-VN',
  'ja': 'ja_JP'
};

// Get stored auth dari chrome.storage (sama seperti fungsi u() di Kalodata)
async function getStoredAuth() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(['authorization', 'region', 'language', 'shopId'], (data) => {
      console.log('Stored auth data:', { ...data, authorization: data.authorization ? 'YES' : 'NO' });
      resolve(data);
    });
  });
}

// Extract SESSION cookie dari authorization string (fungsi ht() di Kalodata)
function extractKalodataCookie(authString) {
  if (!authString) return {};
  
  // Cari SESSION= dari cookie string
  const sessionPart = authString.split(';').find(part => part.trim().startsWith('SESSION='));
  
  if (sessionPart) {
    // Return object dengan key 'KalodataCookie' dan value adalah FULL STRING "SESSION=xxx"
    return { KalodataCookie: sessionPart.trim() };
  }
  
  return {};
}

// Inject cookie dari Kalodata page
async function injectCookieFromPage() {
  try {
    const tabs = await chrome.tabs.query({ url: 'https://www.kalodata.com/*' });
    
    if (tabs.length === 0) {
      console.log('No Kalodata tab found');
      return null;
    }
    
    const results = await chrome.scripting.executeScript({
      target: { tabId: tabs[0].id },
      func: () => document.cookie
    });
    
    const cookieString = results[0]?.result;
    
    if (cookieString) {
      await chrome.storage.sync.set({ authorization: cookieString });
      console.log('Cookie captured and stored');
      return cookieString;
    }
    
    return null;
  } catch (error) {
    console.error('Error injecting cookie:', error);
    return null;
  }
}

// Main fetch function (fungsi u() di Kalodata asli)
async function fetchWithAuth(url, requestParams) {
  return new Promise(async (resolve, reject) => {
    try {
      // Get auth dari storage
      let auth = await getStoredAuth();
      
      // Jika tidak ada authorization, coba inject dari page
      if (!auth.authorization) {
        console.log('No authorization, trying to inject from page...');
        const injected = await injectCookieFromPage();
        if (injected) {
          auth = await getStoredAuth();
        } else {
          reject({ success: false, msg: 'No SESSION cookie. Please login to Kalodata first.' });
          return;
        }
      }
      
      // Clone params
      let params = JSON.parse(JSON.stringify(requestParams));
      
      // Add countryRegion dan currentVersion (seperti Kalodata asli)
      if (typeof params === 'object' && !Array.isArray(params)) {
        params.countryRegion = REGION_MAP[auth.region] || REGION_MAP['US'];
        params.currentVersion = '2.1.3';
      }
      
      // Build headers (PERSIS seperti Kalodata asli)
      const headers = {
        'accept': 'application/json',
        'accept-language': 'zh-CN,zh;q=0.9',
        'content-type': 'application/json',
        'Country-Region': encodeURIComponent(REGION_MAP[auth.region] || REGION_MAP['US']),
        'Language': LANGUAGE_MAP[auth.language] || 'zh-CN',
        'X-System-ID': 'relate',
        ...extractKalodataCookie(auth.authorization)  // ← SPREAD KalodataCookie ke headers
      };
      
      // Add X-Shop-ID - prioritas: params > storage
      const shopId = params.shopId || auth.shopId;
      if (shopId) {
        headers['X-Shop-ID'] = shopId;
      }
      
      console.log('Making request to:', url);
      console.log('Headers:', { ...headers, KalodataCookie: headers.KalodataCookie ? 'SESSION=***' : 'NONE' });
      
      // Fetch API call (persis seperti Kalodata)
      fetch(url, {
        method: 'POST',
        headers: headers,
        referrerPolicy: 'strict-origin-when-cross-origin',
        body: JSON.stringify(params),
        mode: 'cors',
        credentials: 'include'
      })
      .then(response => response.json())
      .then(data => {
        console.log('Response received:', { success: data.success, code: data.code, hasData: !!data.data });
        
        // Error handling (sama seperti Kalodata asli)
        if (data.code === '100101105' || data.code === '100101106') {
          reject({ success: false, msg: 'Token invalid. Please login again.', code: data.code });
          return;
        }
        
        if (data.code === '000009999') {
          reject({ success: false, msg: 'System error', code: data.code });
          return;
        }
        
        if (['200100129', '200100125'].includes(data.code)) {
          reject({ success: false, msg: 'Plan expired or limit reached', code: data.code });
          return;
        }
        
        if (!data.success && data.msg) {
          reject({ success: false, msg: data.msg, code: data.code });
          return;
        }
        
        // Success
        if (data.success) {
          resolve(data);
        } else {
          reject(data);
        }
      })
      .catch(error => {
        console.error('Fetch error:', error);
        reject({ success: false, msg: error.message });
      });
      
    } catch (error) {
      console.error('fetchWithAuth error:', error);
      reject({ success: false, msg: error.message });
    }
  });
}

// API: Get creator list
async function fetchCreatorList(params) {
  console.log('=== Fetching Creator List ===');
  console.log('Params:', params);
  
  try {
    const data = await fetchWithAuth(
      `${API_BASE}/api/v1/tt/expert/info/list`,
      params
    );
    
    console.log('✅ Success! Total creators:', data.data?.total || 0);
    return data;
  } catch (error) {
    console.error('❌ Primary endpoint failed:', error);
    
    // Jika gagal karena shopId atau SQL error, throw error dengan message jelas
    if (error.code === '000999002') {
      throw new Error('Please login to Kalodata first to initialize your session');
    }
    
    if (error.code === '000009999') {
      throw new Error('Kalodata API error. Please try again or contact support.');
    }
    
    throw error;
  }
}

// API: Get creator detail
async function fetchCreatorDetail(expertId) {
  console.log('=== Fetching Creator Detail ===');
  console.log('Expert ID:', expertId);
  
  try {
    const data = await fetchWithAuth(
      `${API_BASE}/api/v1/tt/expert/detail`,
      { expertId }
    );
    
    console.log('✅ Detail fetched successfully');
    return data;
  } catch (error) {
    console.error('❌ Failed to fetch detail:', error);
    throw error;
  }
}


// Listen messages dari popup atau content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('📩 Message received:', request.action);
  
  if (request.action === 'scrapeCreators') {
    handleScrapeCreators(request.params)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true; // Keep channel open
  }
  
  if (request.action === 'fetchCreatorDetail') {
    fetchCreatorDetail(request.expertId)
      .then(data => sendResponse({ success: true, data }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === 'checkSession') {
    getStoredAuth()
      .then(auth => {
        const cookieData = extractKalodataCookie(auth.authorization);
        const hasSession = !!cookieData.KalodataCookie;
        sendResponse({ 
          success: true, 
          hasSession: hasSession,
          message: hasSession ? '✅ Session active' : '❌ No session'
        });
      })
      .catch(error => {
        sendResponse({ success: false, hasSession: false, message: 'Error' });
      });
    return true;
  }
  
  if (request.action === 'openKalodata') {
    chrome.tabs.create({ url: 'https://www.kalodata.com/explore' }, (tab) => {
      sendResponse({ success: true, tabId: tab.id });
    });
    return true;
  }
  
  if (request.action === 'storeCookie') {
    // Message dari content script
    if (request.cookie) {
      chrome.storage.sync.set({ 
        authorization: request.cookie,
        region: request.region || 'US',
        language: request.language || 'zh',
        shopId: request.shopId || ''
      }).then(() => {
        console.log('✅ Cookie stored to chrome.storage.sync');
        sendResponse({ success: true });
      }).catch(error => {
        console.error('❌ Error storing cookie:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;
    }
  }
});

// Main scraping handler (multi-page support)
async function handleScrapeCreators(params) {
  try {
    console.log('🚀 Starting scrape...', params);
    
    // Check auth
    const auth = await getStoredAuth();
    if (!auth.authorization) {
      console.log('⚠️ No authorization, trying to inject...');
      await injectCookieFromPage();
    }
    
    const results = {
      creators: [],
      total: 0,
      pages: 0
    };
    
    let currentPage = params.page || 1;
    const pageSize = params.pageSize || 20;
    const maxPages = params.maxPages || 5;
    
    // Loop through pages
    for (let i = 0; i < maxPages; i++) {
      console.log(`📄 Fetching page ${currentPage}...`);
      
      const requestParams = {
        ...params,
        page: currentPage,
        pageSize: pageSize
      };
      
      try {
        const data = await fetchCreatorList(requestParams);
        
        if (!data.data || !data.data.records) {
          console.log('✋ No more data');
          break;
        }
        
        const creators = data.data.records;
        results.creators.push(...creators);
        results.total = data.data.total || 0;
        results.pages = currentPage;
        
        console.log(`✅ Page ${currentPage}: ${creators.length} creators (total: ${results.creators.length}/${results.total})`);
        
        // Stop conditions
        if (creators.length < pageSize || results.creators.length >= results.total) {
          console.log('🎉 All data fetched!');
          break;
        }
        
        currentPage++;
        
        // Rate limit protection
        await new Promise(resolve => setTimeout(resolve, 500));
        
      } catch (error) {
        console.error(`❌ Error on page ${currentPage}:`, error);
        
        if (results.creators.length > 0) {
          results.error = `Stopped at page ${currentPage}: ${error.message}`;
          break;
        }
        
        throw error;
      }
    }
    
    console.log(`✅ Scraping complete: ${results.creators.length} creators from ${results.pages} pages`);
    
    return { success: true, data: results };
    
  } catch (error) {
    console.error('💥 Scraping failed:', error);
    return { success: false, error: error.message };
  }
}

console.log('✅ Kalodata Creator Scraper - Background Service Worker loaded');

