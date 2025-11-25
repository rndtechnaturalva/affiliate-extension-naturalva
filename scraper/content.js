// Content Script - PERSIS seperti Kalodata asli
// Inject di document_start untuk capture cookie secepatnya

(function() {
  console.log('🟢 Kalodata Scraper Content Script loaded on:', window.location.href);
  
  // Function untuk extract dan send cookie ke background
  function captureCookie() {
    const cookie = document.cookie;
    
    if (!cookie || !cookie.includes('SESSION=')) {
      console.log('⏳ No SESSION cookie yet');
      return false;
    }
    
    console.log('✅ SESSION cookie found!');
    
    // Send ke background untuk storage
    chrome.runtime.sendMessage({
      action: 'storeCookie',
      cookie: cookie,
      region: getRegionFromPage(),
      language: getLanguageFromPage()
    }, (response) => {
      if (response?.success) {
        console.log('✅ Cookie sent to background successfully');
      }
    });
    
    return true;
  }
  
  // Extract region dari page (jika ada)
  function getRegionFromPage() {
    try {
      // Try localStorage
      const region = localStorage.getItem('kalo_region');
      if (region) return region;
      
      // Default US
      return 'US';
    } catch {
      return 'US';
    }
  }
  
  // Extract language dari page
  function getLanguageFromPage() {
    try {
      const lang = localStorage.getItem('kalo_language') || 
                   document.documentElement.lang || 
                   'zh';
      return lang;
    } catch {
      return 'zh';
    }
  }
  
  // Check immediately
  if (document.cookie.includes('SESSION=')) {
    console.log('✅ Cookie ready at injection time');
    captureCookie();
  } else {
    console.log('⏳ Waiting for SESSION cookie...');
    
    // Watch for cookie changes (Kalodata asli pakai ini)
    let checkCount = 0;
    const checkInterval = setInterval(() => {
      checkCount++;
      
      if (captureCookie()) {
        clearInterval(checkInterval);
        console.log('✅ Cookie captured after', checkCount, 'checks');
      }
      
      // Stop after 30 seconds
      if (checkCount > 60) {
        clearInterval(checkInterval);
        console.log('⏹️ Stopped checking for cookie');
      }
    }, 500);
    
    // Also watch DOM ready (sometimes cookie set after DOM loads)
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        console.log('📄 DOM loaded, checking cookie...');
        captureCookie();
      });
    }
  }
  
  // Verify login status (seperti Kalodata asli)
  async function verifyLoginStatus() {
    try {
      const response = await fetch('https://www.kalodata.com/user/queryProfile', {
        method: 'GET',
        credentials: 'include'
      });
      
      const data = await response.json();
      
      if (data.success && data.data) {
        console.log('✅ Login verified:', data.data.nickname || 'User');
        
        // Extract shopId, region, language dari profile
        const profileData = {
          shopId: data.data.shopId || data.data.shop_id || '',
          region: data.data.region || 'US',
          language: data.data.language || 'zh'
        };
        
        console.log('📦 Profile data:', profileData);
        
        // Update storage dengan profile data
        chrome.storage.sync.get(['authorization'], (stored) => {
          chrome.storage.sync.set({
            authorization: stored.authorization,
            ...profileData
          }, () => {
            console.log('✅ Profile data saved to storage');
          });
        });
        
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('❌ Verify login error:', error);
      return false;
    }
  }
  
  // Check login status setelah 2 detik (kasih waktu cookie set)
  setTimeout(() => {
    if (document.cookie.includes('SESSION=')) {
      verifyLoginStatus();
    }
  }, 2000);
  
})();
