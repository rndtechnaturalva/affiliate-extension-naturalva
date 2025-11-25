// Content script untuk inject floating button dan modal
console.log('🚀 Content script loaded on:', window.location.href);

// Prevent multiple injections completely - exit early if already loaded
if (window.__EXTENSION_CONTENT_LOADED__) {
  console.log('⚠️ Content script already loaded, skipping to prevent duplicate declarations');
  // DON'T re-run - listener is already registered
  throw new Error('Content script already loaded'); // This will silently fail injection
}
window.__EXTENSION_CONTENT_LOADED__ = true;

// Force create button immediately for testing
console.log('⚡ FORCING BUTTON CREATION - TEST MODE');

// Inject external page context helper (bypasses CSP)
function injectPageContextHelper() {
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL('page-context-helper.js');
  script.onload = function() {
    console.log('✅ Page context helper loaded');
    this.remove();
  };
  script.onerror = function() {
    console.error('❌ Failed to load page context helper');
  };
  (document.head || document.documentElement).appendChild(script);
}

// Inject on TikTok Affiliate pages
if (window.location.hostname === 'affiliate-id.tokopedia.com') {
  injectPageContextHelper();
}

// Track last search query to prevent duplicate executions
let lastSearchQuery = null;
let lastSearchTime = 0;
let isSearching = false;

// Search queue for sequential execution
let searchQueue = [];
let isProcessingQueue = false;

const PAGE_CONTEXT_COMMAND_FLAG = '__EXTENSION_HELPER_COMMAND__';

function sendPageContextCommand(command, payload) {
  const message = { [PAGE_CONTEXT_COMMAND_FLAG]: true, command };
  if (payload !== undefined) {
    message.payload = payload;
  }
  window.postMessage(message, '*');
}

function normalizeHandle(value) {
  if (!value) return '';
  return String(value).trim().replace(/^@+/, '').toLowerCase();
}

function extractProfilesFromResponse(response) {
  if (!response) return [];
  if (Array.isArray(response.creator_profile_list)) {
    return response.creator_profile_list;
  }
  if (Array.isArray(response?.data?.creator_profile_list)) {
    return response.data.creator_profile_list;
  }
  return [];
}

function extractHandleFromProfile(profile) {
  if (!profile) return '';
  const handleCandidates = [
    profile.handle,
    profile.unique_id,
    profile.creator_unique_id,
    profile.creator_handle,
    profile.username
  ];
  for (const candidate of handleCandidates) {
    if (!candidate) continue;
    if (typeof candidate === 'string') {
      return candidate;
    }
    if (typeof candidate === 'object') {
      if (candidate.value) return candidate.value;
      if (candidate.display_name) return candidate.display_name;
    }
  }
  return '';
}

function findMatchingProfile(response, normalizedQuery) {
  const profiles = extractProfilesFromResponse(response);
  
  // IMPORTANT: Accept ANY result from TikTok, even if username doesn't match
  // TikTok search algorithm may return different/similar creators
  // First, try exact match
  for (const profile of profiles) {
    const handle = normalizeHandle(extractHandleFromProfile(profile));
    if (handle && handle === normalizedQuery) {
      return { profile, handle, exactMatch: true };
    }
  }
  
  // If no exact match but have results, return first result
  // This handles cases where username changed or TikTok returns "similar" creators
  if (profiles.length > 0) {
    const firstProfile = profiles[0];
    const handle = normalizeHandle(extractHandleFromProfile(firstProfile));
    console.log(`⚠️ No exact match for "${normalizedQuery}", accepting first result: "${handle}"`);
    return { profile: firstProfile, handle, exactMatch: false };
  }
  
  // No results at all
  return null;
}

function collectHandles(response) {
  return extractProfilesFromResponse(response)
    .map(profile => normalizeHandle(extractHandleFromProfile(profile)))
    .filter(Boolean);
}

function domContainsHandle(normalizedQuery) {
  if (!normalizedQuery) return false;
  const variants = [normalizedQuery, `@${normalizedQuery}`];
  const selectors = [
    '[data-tid*="creator"]',
    '.creator-card',
    '.creator-item',
    '.creator-info',
    'a[href*="/creator/"]'
  ];
  for (const selector of selectors) {
    const elements = document.querySelectorAll(selector);
    for (const element of elements) {
      const text = element.textContent?.toLowerCase() || '';
      if (variants.some(variant => variant && text.includes(variant))) {
        return true;
      }
      const href = element.getAttribute?.('href')?.toLowerCase() || '';
      if (variants.some(variant => variant && href.includes(variant))) {
        return true;
      }
    }
  }
  return false;
}

function waitForHandleInDOM(normalizedQuery, timeoutMs = 3000) {
  return new Promise((resolve) => {
    if (!document.body) {
      resolve(false);
      return;
    }
    if (domContainsHandle(normalizedQuery)) {
      resolve(true);
      return;
    }
    let observer;
    let timer;
    const cleanup = () => {
      if (observer) observer.disconnect();
      if (timer) clearTimeout(timer);
    };
    observer = new MutationObserver(() => {
      if (domContainsHandle(normalizedQuery)) {
        cleanup();
        resolve(true);
      }
    });
    timer = setTimeout(() => {
      cleanup();
      resolve(false);
    }, timeoutMs);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
  });
}

async function validateSearchResult(normalizedQuery, response) {
  const match = findMatchingProfile(response, normalizedQuery);
  if (match) {
    return {
      matched: true,
      source: 'response',
      handle: match.handle
    };
  }
  const uiMatch = await waitForHandleInDOM(normalizedQuery, 2000);
  if (uiMatch) {
    return {
      matched: true,
      source: 'ui',
      handle: normalizedQuery
    };
  }
  return {
    matched: false,
    observedHandles: collectHandles(response)
  };
}

// Process search queue sequentially
async function processSearchQueue() {
  if (isProcessingQueue || searchQueue.length === 0) {
    return;
  }
  
  isProcessingQueue = true;
  console.log(`🔄 Processing search queue (${searchQueue.length} items)`);
  
  while (searchQueue.length > 0) {
    const { query, sendResponse } = searchQueue.shift();
    console.log(`⚡ Processing queued search: "${query}" (${searchQueue.length} remaining)`);
    
      // Wait for previous search to complete (cooldown handled in executeSearch)
      const result = await executeSearch(query, sendResponse);
    
      if (!result?.success) {
        // Short buffer before retrying queue after failure
        await new Promise(resolve => setTimeout(resolve, 500));
      }
  }
  
  isProcessingQueue = false;
  console.log('✅ Search queue processing complete');
}

// Expose executeSearch globally for executeScript fallback
window.executeSearchDirect = (query, callback) => {
  console.log('🔧 Direct executeSearch called for:', query);
  executeSearch(query, callback, 0);
};

// Execute a single search with retry mechanism
async function executeSearch(query, sendResponse, retryCount = 0) {
  const MAX_RETRIES = 2;
  
  return new Promise(async (resolve) => {
    const finalize = (success) => {
      // Keep searching flag true during cooldown to delay next task
      const cooldown = success ? 3000 : 0;
      setTimeout(() => {
        isSearching = false;
        resolve({ success });
      }, cooldown);
    };
    // Mark as searching
    isSearching = true;
    lastSearchQuery = query;
    lastSearchTime = Date.now();
    
    const retryText = retryCount > 0 ? ` (Retry ${retryCount}/${MAX_RETRIES})` : '';
    console.log(`🎯 Starting search for: "${query}"${retryText}`);
    
    const normalizedQuery = normalizeHandle(query);
    const searchStartTime = Date.now();
    let finished = false;
    let timeoutId = null;
    let interceptEventFired = false;

    const cleanup = () => {
      console.log('🧹 Cleaning up event listeners');
      window.removeEventListener('__EXTENSION_XHR_CAPTURED__', captureHandler);
      document.removeEventListener('__EXTENSION_XHR_CAPTURED__', captureHandler);
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const finishSuccess = ({ data, source, handle }) => {
      if (finished) return;
      finished = true;
      cleanup();
      const duration = Date.now() - searchStartTime;
      console.log(`🎉 Search validated via ${source} after ${duration}ms for @${handle || query}`);
      sendResponse({
        success: true,
        data,
        query,
        duration,
        matchedHandle: handle,
        validationSource: source
      });
      finalize(true);
    };

    const finishFailure = (message) => {
      if (finished) return;
      finished = true;
      cleanup();
      
      // Retry logic
      if (retryCount < MAX_RETRIES && !interceptEventFired) {
        console.warn(`⚠️ Search attempt ${retryCount + 1} failed, retrying...`);
        // Wait 2 seconds before retry
        setTimeout(() => {
          executeSearch(query, sendResponse, retryCount + 1);
        }, 2000);
        return;
      }
      
      console.error('❌ Search failed after all retries:', message);
      sendResponse({ success: false, error: message, query, retries: retryCount });
      finalize(false);
    };

    const captureHandler = (event) => {
      if (finished) return;
      interceptEventFired = true;
      const responseData = event.detail;
      console.log('📨 ✅✅✅ RECEIVED XHR CAPTURE EVENT from page context!', {
        hasDetail: !!event.detail,
        hasCreatorList: !!event.detail?.creator_profile_list,
        code: event.detail?.code,
        retry: retryCount
      });
      validateSearchResult(normalizedQuery, responseData)
        .then((validation) => {
          if (finished) return;
          if (validation.matched) {
            finishSuccess({
              data: responseData,
              source: validation.source,
              handle: validation.handle || normalizedQuery
            });
          } else {
            console.warn('⚠️ Response received but username not present yet, waiting...', {
              query,
              observedHandles: validation.observedHandles
            });
          }
        })
        .catch((error) => {
          console.error('❌ Validation error:', error);
        });
    };

    // Listen on both window and document
    console.log('👂 Setting up event listeners for __EXTENSION_XHR_CAPTURED__');
    window.addEventListener('__EXTENSION_XHR_CAPTURED__', captureHandler);
    document.addEventListener('__EXTENSION_XHR_CAPTURED__', captureHandler);
    console.log('👂 Event listeners registered on window and document');

    const MAX_WAIT_MS = 30000; // 30 seconds per attempt
    timeoutId = setTimeout(() => {
      const hasSearchInput = !!document.querySelector('input[data-tid="m4b_input_search"]');
      const errorDetails = [
        `⏰ Timeout after ${MAX_WAIT_MS}ms waiting for search response`,
        ``,
        `Query: "${query}" (normalized: "${normalizedQuery}")`,
        `Page: ${window.location.href}`,
        `Search Input: ${hasSearchInput ? '✅ Found' : '❌ Not Found'}`,
        `Intercept Event Fired: ${interceptEventFired ? '✅ Yes' : '❌ No'}`,
        `Retry Attempt: ${retryCount}/${MAX_RETRIES}`,
        ``,
        `Possible causes:`,
        `• TikTok API slow or not responding (try manual search)`,
        `• Network connectivity issues`,
        `• Search returned no results or error`,
        `• XHR interceptor failed to capture response`,
        ``,
        `💡 Suggestion: ${retryCount < MAX_RETRIES ? 'Retrying automatically...' : 'Check browser console for "🎯 Intercepted" logs'}`
      ].join('\n');
      finishFailure(errorDetails);
    }, MAX_WAIT_MS);
    
    // Wait for search input to be available (max 5 seconds)
    const waitForInput = async () => {
      for (let i = 0; i < 50; i++) { // 50 attempts x 100ms = 5 seconds max
        const input = document.querySelector('input[data-tid="m4b_input_search"]');
        if (input) {
          console.log('✅ Found search input:', input);
          return input;
        }
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      return null;
    };
    
    const searchInput = await waitForInput();
    if (!searchInput) {
      console.error('❌ Search input not found after 5 seconds');
      cleanup();
      sendResponse({ success: false, error: 'Search input not found - page may not be fully loaded' });
      finalize(false);
      return;
    }
    
    // Focus on input first
    searchInput.focus();
    
    // Clear existing value
    searchInput.value = '';
    searchInput.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    searchInput.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
    
    console.log('🧹 Cleared input');
    
    // Set new value instantly (no typing simulation needed)
    setTimeout(() => {
      // Set value directly
      searchInput.value = query;
      
      // Dispatch events
      searchInput.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
      searchInput.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
      
      console.log('✅ Value set:', searchInput.value);
      
      // Trigger search immediately
      setTimeout(() => {
        console.log('🔍 Triggering search by pressing Enter...');
        
        // Press Enter key to trigger search
        const enterEvent = new KeyboardEvent('keydown', {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true
        });
        searchInput.dispatchEvent(enterEvent);
        
        // Also dispatch keyup for completeness
        const keyupEvent = new KeyboardEvent('keyup', {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true
        });
        searchInput.dispatchEvent(keyupEvent);
        
        console.log('✅ Enter key pressed');
        
        // Additional wait happens via validation + timeout
        
      }, 100); // Reduced delay
    }, 50); // Minimal initial delay
  });
}

// ByteOversea helper now lives inside page-context-helper.js

// Listen message dari background untuk capture stack trace
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // DOM Manipulation: Trigger search via actual UI interaction
  if (request.action === 'triggerSearch') {
    console.log('🔍 Triggering search via DOM manipulation:', request.params);
    
    const { query } = request.params;
    const now = Date.now();
    
    // Check if this is a duplicate request (within 2 seconds)
    if (query === lastSearchQuery && (now - lastSearchTime) < 2000) {
      console.warn('⚠️ Duplicate search request detected, ignoring');
      sendResponse({ success: false, error: 'Duplicate search request' });
      return;
    }
    
    // If currently searching, add to queue
    if (isSearching) {
      console.log(`📝 Search in progress, queueing: "${query}" (queue size: ${searchQueue.length})`);
      searchQueue.push({ query, sendResponse });
      
      // Start processing queue if not already processing
      if (!isProcessingQueue) {
        processSearchQueue();
      }
      
      return true; // Keep channel open
    }
    
    // Execute search immediately
    executeSearch(query, sendResponse);
    
    return true; // Keep message channel open for async response
  }
  
  // Execute fetch in page context (from Laravel task)
  if (request.action === 'executeFetch') {
    console.log('📥 Received executeFetch from background:', request.params);
    
    const { url, method, body, credentials } = request.params;
    
    // Build URL with credentials - JANGAN encode anti-bot params!
    // TikTok sensitive terhadap encoding - parameter harus sama persis seperti aslinya
    const baseUrl = url.split('?')[0];
    
    // Build query params array dengan order yang EXACT
    const params = [];
    params.push('user_language=id-ID');
    params.push('aid=4331');
    params.push('app_name=i18n_ecom_alliance');
    params.push('device_id=0');
    
    // fp position 5 (CRITICAL!)
    if (credentials.fp) params.push(`fp=${credentials.fp}`);
    
    params.push('device_platform=web');
    params.push('cookie_enabled=true');
    params.push('screen_width=1280');
    params.push('screen_height=800');
    params.push('browser_language=en-US');
    params.push('browser_platform=Win32');
    params.push('browser_name=Mozilla');
    // CRITICAL: Spasi harus jadi + bukan %20, kurung jadi %28/%29
    params.push('browser_version=5.0+(Windows+NT+10.0%3B+Win64%3B+x64)+AppleWebKit%2F537.36+(KHTML,+like+Gecko)+Chrome%2F142.0.0.0+Safari%2F537.36');
    params.push('browser_online=true');
    params.push('timezone_name=Asia%2FJakarta');
    
    // Shop credentials
    if (credentials.shop_id) params.push(`oec_seller_id=${credentials.shop_id}`);
    if (credentials.shop_region) params.push(`shop_region=${credentials.shop_region}`);
    
    // Anti-bot params LAST - JANGAN encode! Pakai raw value dari TikTok
    if (credentials.msToken) params.push(`msToken=${credentials.msToken}`);
    if (credentials.x_bogus) params.push(`X-Bogus=${credentials.x_bogus}`);
    if (credentials.x_gnarly) params.push(`X-Gnarly=${credentials.x_gnarly}`);
    
    const requestUrl = baseUrl + '?' + params.join('&');
    
    console.log('🔗 Final URL:', requestUrl);
    console.log('📊 URL length:', requestUrl.length);
    
    // Execute XHR directly from content script (no inline script injection needed!)
    // Content script runs in isolated world but can still make requests
    const xhr = new XMLHttpRequest();
    
    console.log('🚀 Executing XHR from content script context');
    console.log('URL:', requestUrl);
    console.log('Method:', method || 'POST');
    
    // Timeout handler
    xhr.timeout = 20000; // 20 second timeout
    xhr.ontimeout = function() {
      console.error('❌ XHR timeout');
      sendResponse({ success: false, error: 'Request timeout' });
    };
    
    xhr.onreadystatechange = function() {
      if (xhr.readyState === XMLHttpRequest.DONE) {
        console.log('📥 XHR status:', xhr.status);
        
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const data = JSON.parse(xhr.responseText);
            console.log('✅ XHR success:', data);
            sendResponse({ success: true, data: data });
          } catch (error) {
            console.error('❌ JSON parse error:', error);
            sendResponse({ success: false, error: 'Invalid JSON response' });
          }
        } else {
          console.error('❌ XHR error:', xhr.status, xhr.statusText);
          sendResponse({ success: false, error: `HTTP ${xhr.status}: ${xhr.statusText}` });
        }
      }
    };
    
    xhr.onerror = function() {
      console.error('❌ XHR network error');
      sendResponse({ success: false, error: 'Network error' });
    };
    
    try {
      xhr.open(method || 'POST', requestUrl, true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.withCredentials = true; // Include cookies
      
      if (body && (method === 'POST' || method === 'PUT')) {
        const bodyString = typeof body === 'string' ? body : JSON.stringify(body);
        xhr.send(bodyString);
      } else {
        xhr.send();
      }
    } catch (error) {
      console.error('❌ XHR execution error:', error);
      sendResponse({ success: false, error: error.toString() });
    }
    
    return true; // Keep message channel open for async response
  }
  
  if (request.action === 'captureStackTrace') {
    sendPageContextCommand('captureStackTrace');
    sendResponse({ success: true });
  }
  
  if (request.action === 'sendByteoversea') {
    sendPageContextCommand('sendByteoversea', request.params);
    sendResponse({ success: true });
  }
});

// Listen postMessage dari injected script
window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  
  if (event.data.type === 'BYTEOVERSEA_FETCH' || event.data.type === 'BYTEOVERSEA_XHR') {
    // Forward ke background
    chrome.runtime.sendMessage({
      action: 'scriptExecutionDetected',
      data: event.data
    });
  }
});

// Buat floating button
const createFloatingButton = () => {
  console.log('🎨 Creating floating button...');
  
  const button = document.createElement('div');
  button.id = 'tokopedia-scraper-btn';
  button.innerHTML = `
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M13 2L3 14h8l-1 8 10-12h-8l1-8z" fill="white" stroke="white" stroke-width="1.5" stroke-linejoin="round"/>
    </svg>
  `;
  
  console.log('🎨 Button element created');
  
  button.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    width: 60px;
    height: 60px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    border-radius: 50%;
    box-shadow: 0 6px 20px rgba(102, 126, 234, 0.4);
    cursor: move;
    z-index: 999999;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.3s ease;
  `;
  
  console.log('🎨 Button styles applied');
  
  // Drag functionality
  let isDragging = false;
  let currentX;
  let currentY;
  let initialX;
  let initialY;
  let xOffset = 0;
  let yOffset = 0;
  
  button.addEventListener('mousedown', (e) => {
    if (e.target === button || button.contains(e.target)) {
      initialX = e.clientX - xOffset;
      initialY = e.clientY - yOffset;
      isDragging = true;
    }
  });
  
  document.addEventListener('mousemove', (e) => {
    if (isDragging) {
      e.preventDefault();
      currentX = e.clientX - initialX;
      currentY = e.clientY - initialY;
      xOffset = currentX;
      yOffset = currentY;
      
      button.style.transform = `translate(${currentX}px, ${currentY}px)`;
    }
  });
  
  document.addEventListener('mouseup', (e) => {
    if (isDragging) {
      initialX = currentX;
      initialY = currentY;
      isDragging = false;
      
      // Jika tidak di-drag, buka modal
      const dragDistance = Math.sqrt(Math.pow(e.clientX - (e.clientX - currentX), 2));
      if (dragDistance < 5) {
        openModal();
      }
    }
  });
  
  button.addEventListener('click', (e) => {
    if (!isDragging) {
      openModal();
    }
  });
  
  button.addEventListener('mouseenter', () => {
    if (!isDragging) {
      button.style.transform = `translate(${xOffset}px, ${yOffset}px) scale(1.1)`;
    }
  });
  
  button.addEventListener('mouseleave', () => {
    if (!isDragging) {
      button.style.transform = `translate(${xOffset}px, ${yOffset}px) scale(1)`;
    }
  });
  
  document.body.appendChild(button);
  console.log('✅ Floating button added to DOM');
  return button;
};

// Buat modal dengan UI dari popup.js
const createModal = () => {
  const modal = document.createElement('div');
  modal.id = 'tokopedia-scraper-modal';
  modal.innerHTML = `
    <div class="modal-overlay">
      <div class="modal-content">
        <div class="modal-header">
          <h2>🔐 Credentials Monitor & Task Execution</h2>
          <button class="close-btn" id="close-modal">&times;</button>
        </div>
        <div class="modal-body">
          <!-- Connection Status -->
          <div class="connection-status">
            <div id="connection-dot" class="connection-dot"></div>
            <span class="connection-text" id="connection-text">Connecting to Socket.IO...</span>
          </div>

          <!-- Credentials Section -->
          <div class="credentials-section">
            <div class="section-header">
              <h3>📋 Credentials</h3>
              <div class="status-badge" id="cred-status">⏳ Waiting...</div>
            </div>
            <div id="credentials-content" class="credentials-content">
              <div class="empty-state">No credentials detected yet. Navigate to TikTok Affiliate page.</div>
            </div>
            <div class="update-info">
              Last update: <span id="last-update">-</span>
            </div>
          </div>

          <!-- Task Execution Section -->
          <div class="task-section">
            <div class="task-header">
              <div class="task-header-left">
                ⚡ Task Execution
              </div>
              <span id="task-status" class="task-status idle">Idle</span>
            </div>
            
            <div class="task-metrics">
              <div class="metric active">
                <div id="active-count" class="metric-value">0</div>
                <div class="metric-label">Active</div>
              </div>
              <div class="metric queued">
                <div id="queued-count" class="metric-value">0</div>
                <div class="metric-label">Queued</div>
              </div>
              <div class="metric">
                <div id="completed-count" class="metric-value">0</div>
                <div class="metric-label">Completed</div>
              </div>
              <div class="metric">
                <div id="failed-count" class="metric-value">0</div>
                <div class="metric-label">Failed</div>
              </div>
            </div>
            
            <div id="task-list" class="task-list">
              <div class="empty-state">
                No tasks yet. Waiting for task execution...
              </div>
            </div>
          </div>

          <!-- Anti-Bot Parameters Section -->
          <div class="antibot-section">
            <div class="antibot-header">
              🔐 Anti-Bot Parameters
              <button id="generate-params" class="btn-small">Generate</button>
            </div>
            <div id="antibot-params" class="antibot-params">
              <div class="param-item">
                <span class="param-label">msToken:</span>
                <span id="param-mstoken" class="param-value">-</span>
              </div>
              <div class="param-item">
                <span class="param-label">X-Bogus:</span>
                <span id="param-xbogus" class="param-value">-</span>
              </div>
              <div class="param-item">
                <span class="param-label">X-Gnarly:</span>
                <span id="param-xgnarly" class="param-value">-</span>
              </div>
              <div class="param-status" id="param-status">
                <small>Click Generate or capture from real request</small>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  
  // Add styles
  const style = document.createElement('style');
  style.textContent = `
    #tokopedia-scraper-modal {
      display: none;
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      z-index: 1000000;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    
    .modal-overlay {
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.75);
      display: flex;
      align-items: center;
      justify-content: center;
      animation: fadeIn 0.3s;
    }
    
    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    
    .modal-content {
      background: white;
      border-radius: 16px;
      width: 90%;
      max-width: 700px;
      max-height: 85vh;
      overflow-y: auto;
      box-shadow: 0 20px 60px rgba(0,0,0,0.3);
      animation: slideUp 0.3s;
    }
    
    @keyframes slideUp {
      from {
        transform: translateY(50px);
        opacity: 0;
      }
      to {
        transform: translateY(0);
        opacity: 1;
      }
    }
    
    .modal-header {
      padding: 20px 24px;
      border-bottom: 1px solid #e5e7eb;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      border-radius: 16px 16px 0 0;
      position: sticky;
      top: 0;
      z-index: 10;
    }
    
    .modal-header h2 {
      margin: 0;
      font-size: 18px;
      font-weight: 600;
    }
    
    .close-btn {
      background: none;
      border: none;
      font-size: 32px;
      color: white;
      cursor: pointer;
      line-height: 1;
      padding: 0;
      width: 32px;
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      transition: background 0.2s;
    }
    
    .close-btn:hover {
      background: rgba(255,255,255,0.2);
    }
    
    .modal-body {
      padding: 20px;
      background: #f9fafb;
    }

    /* Connection Status */
    .connection-status {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      background: white;
      border-radius: 8px;
      font-size: 12px;
      margin-bottom: 16px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }

    .connection-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #ef4444;
      flex-shrink: 0;
    }

    .connection-dot.connected {
      background: #10b981;
      animation: pulse 2s infinite;
    }

    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.5; }
    }

    .connection-text {
      font-weight: 500;
      color: #374151;
    }

    /* Credentials Section */
    .credentials-section {
      background: white;
      border-radius: 12px;
      padding: 16px;
      margin-bottom: 16px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }

    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
    }

    .section-header h3 {
      margin: 0;
      font-size: 14px;
      font-weight: 600;
      color: #333;
    }

    .status-badge {
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 11px;
      font-weight: 600;
      background: #e5e7eb;
      color: #6b7280;
    }

    .status-badge.detected {
      background: #d1fae5;
      color: #065f46;
    }

    .credentials-content {
      font-size: 11px;
    }

    .cred-item {
      margin-bottom: 10px;
      padding: 10px;
      background: #f9fafb;
      border-radius: 6px;
    }

    .cred-label {
      font-weight: 600;
      color: #666;
      margin-bottom: 4px;
      font-size: 10px;
      text-transform: uppercase;
    }

    .cred-value {
      color: #333;
      word-break: break-all;
      font-family: 'Courier New', monospace;
      font-size: 11px;
    }

    .update-info {
      text-align: center;
      font-size: 10px;
      color: #9ca3af;
      margin-top: 10px;
      font-style: italic;
    }

    /* Task Section */
    .task-section {
      background: white;
      border-radius: 12px;
      padding: 16px;
      margin-bottom: 16px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }

    .task-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
    }

    .task-header-left {
      font-size: 14px;
      font-weight: 600;
      color: #333;
    }

    .task-status {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 10px;
      font-weight: 600;
    }

    .task-status.idle {
      background: #e5e7eb;
      color: #6b7280;
    }

    .task-status.executing {
      background: #dbeafe;
      color: #1e40af;
      animation: pulse 2s infinite;
    }

    .task-metrics {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 12px;
    }

    .metric {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 10px;
      background: #f9fafb;
      border-radius: 8px;
    }

    .metric-value {
      font-size: 20px;
      font-weight: 700;
      color: #667eea;
    }

    .metric-label {
      font-size: 9px;
      color: #6b7280;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .metric.active .metric-value {
      color: #10b981;
    }

    .metric.queued .metric-value {
      color: #f59e0b;
    }

    .task-list {
      max-height: 200px;
      overflow-y: auto;
      background: #f9fafb;
      border-radius: 8px;
      padding: 8px;
    }

    .task-item {
      padding: 10px;
      background: white;
      border-left: 4px solid #667eea;
      margin-bottom: 8px;
      font-size: 11px;
      border-radius: 6px;
      transition: all 0.2s;
    }

    .task-item:hover {
      transform: translateX(2px);
    }

    .task-item.success {
      border-left-color: #10b981;
    }

    .task-item.failed {
      border-left-color: #ef4444;
    }

    .task-item.executing {
      border-left-color: #3b82f6;
      animation: taskPulse 2s infinite;
    }

    @keyframes taskPulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.7; }
    }

    .task-id {
      font-weight: 600;
      color: #667eea;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .task-url {
      color: #666;
      font-size: 10px;
      margin-top: 6px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-family: 'Courier New', monospace;
    }

    .task-time {
      color: #9ca3af;
      font-size: 9px;
    }

    /* Anti-Bot Section */
    .antibot-section {
      background: #fef3c7;
      border-radius: 12px;
      padding: 16px;
      border: 2px solid #fbbf24;
    }

    .antibot-header {
      font-size: 13px;
      font-weight: 600;
      color: #92400e;
      margin-bottom: 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .antibot-params {
      display: grid;
      gap: 8px;
    }

    .param-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .param-label {
      font-size: 10px;
      font-weight: 600;
      color: #92400e;
      text-transform: uppercase;
    }

    .param-value {
      font-size: 10px;
      color: #333;
      word-break: break-all;
      font-family: 'Courier New', monospace;
      background: white;
      padding: 6px 8px;
      border-radius: 4px;
    }

    .param-status {
      margin-top: 8px;
      text-align: center;
      color: #92400e;
      font-size: 11px;
    }

    .param-status.cached {
      color: #10b981;
    }

    .param-status.error {
      color: #ef4444;
    }

    .btn-small {
      padding: 6px 12px;
      border: none;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      background: white;
      color: #92400e;
      transition: all 0.2s;
      box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }

    .btn-small:hover {
      background: #fff;
      transform: translateY(-1px);
      box-shadow: 0 2px 6px rgba(0,0,0,0.15);
    }

    .empty-state {
      color: #9ca3af;
      font-size: 11px;
      text-align: center;
      padding: 24px 16px;
      font-style: italic;
    }

    /* Scrollbar styling */
    .task-list::-webkit-scrollbar,
    .modal-content::-webkit-scrollbar {
      width: 6px;
    }

    .task-list::-webkit-scrollbar-track,
    .modal-content::-webkit-scrollbar-track {
      background: #f1f1f1;
      border-radius: 10px;
    }

    .task-list::-webkit-scrollbar-thumb,
    .modal-content::-webkit-scrollbar-thumb {
      background: #667eea;
      border-radius: 10px;
    }

    .task-list::-webkit-scrollbar-thumb:hover,
    .modal-content::-webkit-scrollbar-thumb:hover {
      background: #5568d3;
    }
  `;
  
  document.head.appendChild(style);
  document.body.appendChild(modal);
  
  // Event listeners
  document.getElementById('close-modal').addEventListener('click', closeModal);
  modal.querySelector('.modal-overlay').addEventListener('click', (e) => {
    if (e.target.classList.contains('modal-overlay')) {
      closeModal();
    }
  });
  
  document.getElementById('generate-params').addEventListener('click', generateAntiBotParams);
  
  return modal;
};

const openModal = () => {
  const modal = document.getElementById('tokopedia-scraper-modal') || createModal();
  modal.style.display = 'block';
  updateModalData();
  
  // Start auto-update
  if (window.modalUpdateInterval) {
    clearInterval(window.modalUpdateInterval);
  }
  window.modalUpdateInterval = setInterval(updateModalData, 1000);
};

const closeModal = () => {
  const modal = document.getElementById('tokopedia-scraper-modal');
  if (modal) {
    modal.style.display = 'none';
  }
  
  // Stop auto-update
  if (window.modalUpdateInterval) {
    clearInterval(window.modalUpdateInterval);
    window.modalUpdateInterval = null;
  }
};

// Update all modal data
const updateModalData = () => {
  updateCredentials();
  updateTaskDisplay();
  updateAntiBotParams();
};

// Update credentials display
const updateCredentials = () => {
  chrome.runtime.sendMessage({ action: 'getCredentials' }, (response) => {
    if (chrome.runtime.lastError) {
      console.error('Runtime error:', chrome.runtime.lastError);
      return;
    }

    const credStatusEl = document.getElementById('cred-status');
    const credContentEl = document.getElementById('credentials-content');
    const lastUpdateEl = document.getElementById('last-update');
    const creds = response?.credentials;
    
    if (creds && creds.shop_id) {
      credStatusEl.textContent = '✅ Detected';
      credStatusEl.className = 'status-badge detected';
      
      credContentEl.innerHTML = `
        <div class="cred-item">
          <div class="cred-label">Shop ID</div>
          <div class="cred-value">${creds.shop_id}</div>
        </div>
        <div class="cred-item">
          <div class="cred-label">Shop Region</div>
          <div class="cred-value">${creds.shop_region}</div>
        </div>
        <div class="cred-item">
          <div class="cred-label">MS Token</div>
          <div class="cred-value">${creds.msToken ? creds.msToken.substring(0, 40) + '...' : '-'}</div>
        </div>
        <div class="cred-item">
          <div class="cred-label">X-Bogus</div>
          <div class="cred-value">${creds.x_bogus ? creds.x_bogus.substring(0, 30) + '...' : '-'}</div>
        </div>
        <div class="cred-item">
          <div class="cred-label">FP</div>
          <div class="cred-value">${creds.fp || '-'}</div>
        </div>
      `;
      
      lastUpdateEl.textContent = new Date(creds.captured_at).toLocaleTimeString();
    } else {
      credStatusEl.textContent = '⏳ Waiting...';
      credStatusEl.className = 'status-badge';
      credContentEl.innerHTML = '<div class="empty-state">No credentials detected yet. Navigate to TikTok Affiliate page.</div>';
      lastUpdateEl.textContent = '-';
    }
  });
};

// Update task display
const updateTaskDisplay = () => {
  chrome.runtime.sendMessage({ action: 'getTaskStatus' }, (response) => {
    if (chrome.runtime.lastError) {
      return;
    }

    const connectionDotEl = document.getElementById('connection-dot');
    const connectionTextEl = document.getElementById('connection-text');
    const taskStatusEl = document.getElementById('task-status');
    const activeCountEl = document.getElementById('active-count');
    const queuedCountEl = document.getElementById('queued-count');
    const completedCountEl = document.getElementById('completed-count');
    const failedCountEl = document.getElementById('failed-count');
    const taskListEl = document.getElementById('task-list');

    if (response) {
      // Update connection status
      if (response.isConnected) {
        connectionDotEl.classList.add('connected');
        connectionTextEl.textContent = '✅ Socket.IO Connected';
      } else {
        connectionDotEl.classList.remove('connected');
        connectionTextEl.textContent = '❌ Socket.IO Disconnected';
      }

      // Update task status badge
      if (response.isExecuting || (response.activeTasks && response.activeTasks > 0)) {
        taskStatusEl.textContent = '⏳ Executing';
        taskStatusEl.className = 'task-status executing';
      } else {
        taskStatusEl.textContent = 'Idle';
        taskStatusEl.className = 'task-status idle';
      }

      // Update metrics
      if (response.metrics) {
        activeCountEl.textContent = response.metrics.active || 0;
        queuedCountEl.textContent = response.metrics.queued || 0;
        completedCountEl.textContent = response.metrics.completed || 0;
        failedCountEl.textContent = response.metrics.failed || 0;
      }

      // Update task list
      const allTasks = response.allTasks || [];
      if (allTasks.length > 0) {
        taskListEl.innerHTML = allTasks.slice(0, 10).map(task => {
          const time = new Date(task.timestamp).toLocaleTimeString();
          const urlShort = task.url ? (task.url.length > 50 ? task.url.substring(0, 50) + '...' : task.url) : 'N/A';
          
          let statusIcon = '⏳';
          let statusClass = '';
          if (task.status === 'completed') {
            statusIcon = '✅';
            statusClass = 'success';
          } else if (task.status === 'failed') {
            statusIcon = '❌';
            statusClass = 'failed';
          } else if (task.status === 'executing') {
            statusIcon = '⏳';
            statusClass = 'executing';
          }
          
          return `
            <div class="task-item ${statusClass}">
              <div class="task-id">
                <span>${statusIcon} Task #${task.id}</span>
                <span class="task-time">${time}</span>
              </div>
              <div class="task-url" title="${task.url || 'N/A'}">${urlShort}</div>
              ${task.error ? `<div style="color: #ef4444; font-size: 10px; margin-top: 4px; font-weight: 500;">⚠️ ${task.error}</div>` : ''}
            </div>
          `;
        }).join('');
      } else {
        taskListEl.innerHTML = '<div class="empty-state">No tasks yet. Waiting for task execution...</div>';
      }
    }
  });
};

// Update anti-bot parameters
const updateAntiBotParams = () => {
  chrome.runtime.sendMessage({ action: 'getAntiBotParams' }, (response) => {
    if (chrome.runtime.lastError || !response?.success) {
      return;
    }
    
    const params = response.params;
    const statusEl = document.getElementById('param-status');
    
    document.getElementById('param-mstoken').textContent = params.msToken 
      ? params.msToken.substring(0, 50) + '...' 
      : '-';
    document.getElementById('param-xbogus').textContent = params.xBogus || '-';
    document.getElementById('param-xgnarly').textContent = params.xGnarly 
      ? params.xGnarly.substring(0, 50) + '...' 
      : '-';
    
    if (response.isCached && params.lastUpdated) {
      const time = new Date(params.lastUpdated).toLocaleString();
      statusEl.textContent = `✅ Cached from: ${time}`;
      statusEl.className = 'param-status cached';
    } else {
      statusEl.textContent = 'Click Generate or capture from real request';
      statusEl.className = 'param-status';
    }
  });
};

const generateAntiBotParams = () => {
  const statusEl = document.getElementById('param-status');
  if (!statusEl) {
    console.warn('⚠️ Anti-bot status element not found');
    return;
  }
  
  statusEl.textContent = '⏳ Generating & Sending via Page...';
  statusEl.className = 'param-status';
  
  chrome.runtime.sendMessage({ action: 'generateAntiBotParams' }, (response) => {
    const runtimeError = chrome.runtime.lastError?.message;
    if (response?.success) {
      statusEl.textContent = '✅ Sent via Page Context (Check Console)';
      statusEl.className = 'param-status cached';
      updateAntiBotParams();
    } else {
      statusEl.textContent = '❌ Error: ' + (response?.error || runtimeError || 'Unknown error');
      statusEl.className = 'param-status error';
    }
  });
};

// Initialize - Wait for body to be ready
function initializeFloatingButton() {
  console.log('🔄 Attempting to create floating button...', {
    bodyExists: !!document.body,
    readyState: document.readyState,
    url: window.location.href
  });
  
  if (!document.body) {
    console.log('⏳ No body yet, retrying in 100ms...');
    setTimeout(initializeFloatingButton, 100);
    return;
  }
  
  try {
    // Check if button already exists
    const existingButton = document.getElementById('tokopedia-scraper-btn');
    if (existingButton) {
      console.log('⚠️ Button already exists, removing old one');
      existingButton.remove();
    }
    
    console.log('🎨 Calling createFloatingButton()...');
    const button = createFloatingButton();
    
    if (button && button.parentElement) {
      console.log('✅ BUTTON SUCCESSFULLY CREATED AND ATTACHED!');
      console.log('Button info:', {
        id: button.id,
        parentElement: button.parentElement.tagName,
        style: button.style.cssText.substring(0, 100)
      });
    } else {
      console.error('❌ Button created but not attached properly');
    }
  } catch (error) {
    console.error('❌ Error creating floating button:', error);
    console.error('Stack:', error.stack);
    // Retry after 1 second
    setTimeout(initializeFloatingButton, 1000);
  }
}

// Force immediate execution
console.log('📍 Starting initialization sequence...');
setTimeout(() => {
  console.log('📍 Timer triggered, calling initializeFloatingButton');
  initializeFloatingButton();
}, 100);

// Multiple initialization strategies
if (document.readyState === 'loading') {
  console.log('📄 Document loading, adding DOMContentLoaded listener');
  document.addEventListener('DOMContentLoaded', () => {
    console.log('📄 DOMContentLoaded event fired');
    initializeFloatingButton();
  });
} else if (document.readyState === 'interactive' || document.readyState === 'complete') {
  console.log('📄 Document already ready:', document.readyState);
  setTimeout(initializeFloatingButton, 200);
}

// Fallback - try again after page load
window.addEventListener('load', () => {
  console.log('📄 Window load event fired');
  const button = document.getElementById('tokopedia-scraper-btn');
  if (!button) {
    console.log('🔄 Window loaded but no button found, retrying...');
    initializeFloatingButton();
  } else {
    console.log('✅ Button exists on window load');
  }
});
