// TikTok Affiliate Content Script - Capture shopId dari URL atau localStorage

(function() {
  console.log('🟢 TikTok Affiliate Content Script loaded on:', window.location.href);
  
  // Extract shopId dari berbagai sources
  function extractShopId() {
    let shopId = null;
    
    // 1. Dari URL parameter
    const urlParams = new URLSearchParams(window.location.search);
    shopId = urlParams.get('shop_id') || urlParams.get('shopId');
    
    if (shopId) {
      console.log('✅ ShopId from URL:', shopId);
      return shopId;
    }
    
    // 2. Dari localStorage
    try {
      const keys = ['shop_id', 'shopId', 'current_shop_id', 'selectedShopId'];
      for (const key of keys) {
        const value = localStorage.getItem(key);
        if (value) {
          shopId = value;
          console.log(`✅ ShopId from localStorage.${key}:`, shopId);
          return shopId;
        }
      }
    } catch (e) {
      console.log('Cannot access localStorage:', e);
    }
    
    // 3. Dari pathname (misalnya /shop/123456/...)
    const pathMatch = window.location.pathname.match(/\/shop\/(\d+)/);
    if (pathMatch) {
      shopId = pathMatch[1];
      console.log('✅ ShopId from pathname:', shopId);
      return shopId;
    }
    
    // 4. Tunggu sampai ada di DOM atau global variable
    if (typeof window.shopId !== 'undefined') {
      shopId = window.shopId;
      console.log('✅ ShopId from window.shopId:', shopId);
      return shopId;
    }
    
    return null;
  }
  
  // Store shopId ke chrome.storage
  function storeShopId(shopId) {
    if (!shopId) return;
    
    chrome.storage.sync.get(['authorization'], (data) => {
      chrome.storage.sync.set({
        authorization: data.authorization,
        shopId: shopId
      }, () => {
        console.log('✅ ShopId stored:', shopId);
      });
    });
  }
  
  // Extract region dari URL
  function extractRegion() {
    const hostname = window.location.hostname;
    
    if (hostname.includes('affiliate-us') || hostname.includes('seller-us')) return 'US';
    if (hostname.includes('affiliate-id') || hostname.includes('tokopedia')) return 'ID';
    if (hostname.includes('seller-vn')) return 'VN';
    if (hostname.includes('seller-sg')) return 'SG';
    if (hostname.includes('seller-th')) return 'TH';
    if (hostname.includes('seller-my')) return 'MY';
    if (hostname.includes('seller-ph')) return 'PH';
    if (hostname.includes('seller-uk')) return 'GB';
    if (hostname.includes('seller-jp')) return 'JP';
    
    return 'US'; // Default
  }
  
  // Try immediately
  let shopId = extractShopId();
  if (shopId) {
    storeShopId(shopId);
    
    // Also store region
    const region = extractRegion();
    chrome.storage.sync.set({ region: region });
  }
  
  // Watch for changes (SPA navigation)
  let lastPath = window.location.pathname;
  setInterval(() => {
    if (window.location.pathname !== lastPath) {
      lastPath = window.location.pathname;
      console.log('📍 Path changed, re-checking shopId...');
      
      shopId = extractShopId();
      if (shopId) {
        storeShopId(shopId);
      }
    }
  }, 2000);
  
  // Listen for page mutations (lazy loaded data)
  const observer = new MutationObserver(() => {
    if (!shopId) {
      shopId = extractShopId();
      if (shopId) {
        storeShopId(shopId);
        observer.disconnect();
      }
    }
  });
  
  if (document.body) {
    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }
  
  // Also check after page load
  window.addEventListener('load', () => {
    setTimeout(() => {
      const finalShopId = extractShopId();
      if (finalShopId) {
        storeShopId(finalShopId);
      }
    }, 2000);
  });
  
})();
