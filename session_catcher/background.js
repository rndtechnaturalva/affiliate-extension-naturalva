// Background Service Worker - Method yang sama seperti Kalodata asli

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

// Script Execution Tracker - menemukan script yang execute URL
const scriptExecutionTracker = [];
const MAX_SCRIPT_LOGS = 50;

// Anti-bot parameters cache
let cachedAntiBotParams = {
  msToken: null,
  xBogus: null,
  xGnarly: null,
  lastUpdated: null
};

// Function to track script execution
function trackScriptExecution(url, initiator, stackTrace) {
  const entry = {
    id: Date.now() + Math.random(),
    timestamp: new Date().toISOString(),
    targetUrl: url,
    initiator: initiator,
    stackTrace: stackTrace,
    scriptUrl: null,
    lineNumber: null,
    functionName: null
  };
  
  // Parse stack trace untuk cari script source
  if (stackTrace) {
    const lines = stackTrace.split('\n');
    for (const line of lines) {
      // Extract URL dan line number dari stack
      const match = line.match(/(https?:\/\/[^\s]+):(\d+):(\d+)/);
      if (match) {
        entry.scriptUrl = match[1];
        entry.lineNumber = match[2];
        break;
      }
      
      // Extract function name
      const funcMatch = line.match(/at\s+([^\s(]+)/);
      if (funcMatch) {
        entry.functionName = funcMatch[1];
      }
    }
  }
  
  scriptExecutionTracker.unshift(entry);
  
  if (scriptExecutionTracker.length > MAX_SCRIPT_LOGS) {
    scriptExecutionTracker.pop();
  }
  
  console.group('🔍 Script Execution Detected');
  console.log('🎯 Target URL:', url);
  console.log('📜 Script:', entry.scriptUrl || 'Unknown');
  console.log('📍 Line:', entry.lineNumber || 'Unknown');
  console.log('⚡ Function:', entry.functionName || 'Unknown');
  console.log('🌐 Initiator:', initiator);
  console.log('📚 Full Stack:', stackTrace);
  console.groupEnd();
  
  return entry;
}

// Get stored cookies/authorization dari chrome.storage (seperti Kalodata asli)
async function getStoredAuth() {
  try {
    const data = await chrome.storage.sync.get(['authorization', 'region', 'language', 'shopId']);
    console.log('Stored auth data:', data);
    return data;
  } catch (error) {
    console.error('Error getting stored auth:', error);
    return {};
  }
}

// Extract SESSION cookie dari authorization string (seperti fungsi ht() di Kalodata)
function extractSessionCookie(authString) {
  if (!authString) return null;
  
  // Jika sudah dalam format "SESSION=xxx", return langsung
  if (authString.startsWith('SESSION=')) {
    return authString;
  }
  
  // Coba extract dari cookie string yang lebih panjang
  const match = authString.split(';').find(part => part.trim().startsWith('SESSION='));
  return match ? match.trim() : null;
}

// Generate anti-bot parameters (based on captured patterns)
function generateAntiBotParams(forceNew = false) {
  const now = Date.now();
  
  // Generate msToken (format: random string with specific pattern)
  const msToken = generateMsToken(forceNew);
  
  // Generate X-Bogus (appears to be base64-like encoded string)
  const xBogus = generateXBogus(forceNew);
  
  // X-Gnarly is complex encoded parameter
  const xGnarly = generateXGnarly();
  
  return {
    msToken,
    xBogus,
    xGnarly,
    generatedAt: new Date().toISOString(),
    expiresIn: 3600000 // 1 hour
  };
}

function generateMsToken(forceNew = false) {
  // Pattern: FNntD7sr3-7n6w4Ar_XqzGUmm7fu42xktLdYVPY50c8EU59TXkXIqn_BsxbQqL4og0wp0S3VNfvaLmIfijAGxpmL2_suCS-ElKwNMPgwxjw2ynQJNnK_bot4IR1Hc7RMs1wpIRGw
  // Uses cached if available and recent (< 30 min)
  if (!forceNew && cachedAntiBotParams.msToken && cachedAntiBotParams.lastUpdated) {
    const age = Date.now() - new Date(cachedAntiBotParams.lastUpdated).getTime();
    if (age < 1800000) { // 30 minutes
      console.log('✅ Using cached msToken');
      return cachedAntiBotParams.msToken;
    }
  }
  
  // Generate new token with similar pattern
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let token = '';
  for (let i = 0; i < 128; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  
  console.warn('⚠️ Generated new msToken (may not work - use captured token)');
  
  // Update cache dengan generated value
  cachedAntiBotParams.msToken = token;
  cachedAntiBotParams.lastUpdated = new Date().toISOString();
  
  return token;
}

function generateXBogus(forceNew = false) {
  // Pattern: DFSzswVo4snEuyUqCT3FqOVRr3Ea
  if (!forceNew && cachedAntiBotParams.xBogus) {
    console.log('✅ Using cached X-Bogus');
    return cachedAntiBotParams.xBogus;
  }
  
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let token = '';
  for (let i = 0; i < 28; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  
  console.warn('⚠️ Generated new X-Bogus (may not work - use captured token)');
  
  // Update cache
  cachedAntiBotParams.xBogus = token;
  
  return token;
}

function generateXGnarly() {
  // Very complex parameter - should use captured value
  if (cachedAntiBotParams.xGnarly) {
    console.log('✅ Using cached X-Gnarly');
    return cachedAntiBotParams.xGnarly;
  }
  
  console.error('❌ X-Gnarly not available - must capture from real request');
  return null;
}

// Inject cookie dari document.cookie (method Kalodata asli)
async function injectCookieFromPage() {
  try {
    const tabs = await chrome.tabs.query({ url: 'https://www.kalodata.com/*' });
    
    if (tabs.length === 0) {
      console.log('No Kalodata tab found');
      return null;
    }
    
    // Execute script di Kalodata tab untuk ambil document.cookie
    const results = await chrome.scripting.executeScript({
      target: { tabId: tabs[0].id },
      func: () => document.cookie
    });
    
    const cookieString = results[0]?.result;
    console.log('Got cookie from page:', cookieString ? 'YES' : 'NO');
    
    if (cookieString) {
      // Simpan ke storage seperti Kalodata asli
      await chrome.storage.sync.set({ authorization: cookieString });
      return cookieString;
    }
    
    return null;
  } catch (error) {
    console.error('Error injecting cookie from page:', error);
    return null;
  }
}

// Fetch API dengan authorization yang benar
async function fetchWithAuth(url, params) {
  // Step 1: Coba ambil dari storage dulu
  let auth = await getStoredAuth();
  let cookieString = extractSessionCookie(auth.authorization);
  
  // Step 2: Jika tidak ada, coba inject dari page
  if (!cookieString) {
    console.log('No stored cookie, trying to inject from page...');
    const injectedCookie = await injectCookieFromPage();
    if (injectedCookie) {
      cookieString = extractSessionCookie(injectedCookie);
      auth = await getStoredAuth(); // Refresh auth data
    }
  }
  
  if (!cookieString) {
    throw new Error('No SESSION cookie found. Please open Kalodata.com and login first.');
  }
  
  console.log('Using cookie for request');
  
  // Build request seperti Kalodata asli
  const requestBody = {
    ...params,
    countryRegion: REGION_MAP[auth.region] || REGION_MAP['US'],
    currentVersion: '2.1.3'
  };
  
  const headers = {
    'accept': 'application/json',
    'accept-language': 'zh-CN,zh;q=0.9',
    'content-type': 'application/json',
    'Country-Region': encodeURIComponent(REGION_MAP[auth.region] || REGION_MAP['US']),
    'Language': auth.language || 'zh-CN',
    'X-System-ID': 'relate',
    'KalodataCookie': cookieString  // ← PENTING: Custom header, BUKAN "Cookie"
  };
  
  // Add shopId ke headers jika ada
  if (auth.shopId) {
    headers['X-Shop-ID'] = auth.shopId;
  }
  
  console.log('Request headers:', { ...headers, KalodataCookie: 'SESSION=***' }); // Hide cookie di log
  
  const response = await fetch(url, {
    method: 'POST',
    headers: headers,
    body: JSON.stringify(requestBody),
    mode: 'cors',
    credentials: 'include',
    referrerPolicy: 'strict-origin-when-cross-origin'
  });
  
  const data = await response.json();
  console.log('Response:', { success: data.success, code: data.code });
  
  // Check error codes seperti Kalodata asli
  if (data.code === '100101105' || data.code === '100101106') {
    throw new Error('Token invalid. Please login to Kalodata again.');
  }
  
  if (data.code === '000009999' || data.msg?.includes('SQLSyntaxErrorException')) {
    throw new Error('Kalodata server error. Please try again later or contact Kalodata support.');
  }
  
  if (!data.success) {
    throw new Error(data.msg || 'API request failed');
  }
  
  return data;
}

// API Call untuk mendapatkan creator list
async function fetchCreatorList(params) {
  console.log('Fetching creator list with params:', params);
  
  try {
    // Try primary endpoint
    const data = await fetchWithAuth(
      `${API_BASE}/api/v1/tt/expert/info/list`,
      params
    );
    
    console.log('Creator list fetched successfully:', data.data?.total || 0, 'total');
    return data;
  } catch (error) {
    console.error('Primary endpoint failed:', error);
    
    // Fallback ke endpoint alternatif jika primary gagal
    if (error.message.includes('server error') || error.message.includes('SQL')) {
      console.log('Trying alternative endpoint...');
      try {
        const fallbackData = await fetchWithAuth(
          `${API_BASE}/api/v1/relate/tt/shop/expert/list/new`,
          params
        );
        return fallbackData;
      } catch (fallbackError) {
        console.error('Fallback endpoint also failed:', fallbackError);
      }
    }
    
    throw error;
  }
}

// API Call untuk mendapatkan detail creator  
async function fetchCreatorDetail(expertId) {
  console.log('Fetching creator detail for:', expertId);
  
  try {
    const data = await fetchWithAuth(
      `${API_BASE}/api/v1/tt/expert/detail`,
      { expertId }
    );
    
    console.log('Creator detail fetched successfully');
    return data;
  } catch (error) {
    console.error('Error fetching creator detail:', error);
    throw error;
  }
}

// Listen messages dari popup atau content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Background received message:', request.action);
  
  if (request.action === 'getCredentials') {
    sendResponse({ credentials: latestCredentials });
    return true;
  }
  
  if (request.action === 'getTaskStatus') {
    // Build task history from activeTasks Map
    const allTasks = [];
    activeTasks.forEach((promise, taskId) => {
      allTasks.push({
        id: taskId,
        status: 'executing',
        timestamp: Date.now(),
        url: 'Processing...'
      });
    });
    
    sendResponse({ 
      isConnected: socketConnection && socketConnection.readyState === WebSocket.OPEN,
      isExecuting: isExecutingTask,
      activeTasks: activeTasks.size,
      lastTask: currentTask,
      allTasks: allTasks,
      metrics: {
        active: activeTasks.size,
        queued: taskQueue.length,
        searchQueued: searchQueue.length,
        completed: 0, // Can be tracked separately if needed
        failed: 0     // Can be tracked separately if needed
      },
      polling: {
        enabled: isPollingEnabled,
        active: !!pollingTimer,
        interval: POLLING_INTERVAL
      }
    });
    return true;
  }
  
  if (request.action === 'startPolling') {
    startTaskPolling();
    sendResponse({ success: true, message: 'Polling started' });
    return true;
  }
  
  if (request.action === 'stopPolling') {
    stopTaskPolling();
    sendResponse({ success: true, message: 'Polling stopped' });
    return true;
  }
  
  if (request.action === 'pollNow') {
    pollForPendingTasks();
    sendResponse({ success: true, message: 'Polling triggered' });
    return true;
  }
  
  if (request.action === 'getPollingLogs') {
    sendResponse({ 
      success: true, 
      logs: pollingLogs,
      totalPolls: totalPolls
    });
    return true;
  }
  
  if (request.action === 'executeTask') {
    // Direct task execution via message (triggered by Socket.IO or API)
    const task = request.task;
    if (!task || !task.id) {
      sendResponse({ success: false, error: 'Invalid task data' });
      return true;
    }
    
    isExecutingTask = true;
    currentTask = task;
    
    executeTaskInBrowser(task)
      .then(result => {
        sendTaskResult(task.id, { success: true, data: result }, null);
        sendResponse({ success: true, data: result });
      })
      .catch(error => {
        sendTaskResult(task.id, { success: false, error: error.message }, null);
        sendResponse({ success: false, error: error.message });
      })
      .finally(() => {
        isExecutingTask = false;
        currentTask = null;
      });
    
    return true;
  }
  
  if (request.action === 'fetchCreators') {
    fetchCreatorList(request.params)
      .then(data => {
        console.log('Sending success response');
        sendResponse({ success: true, data });
      })
      .catch(error => {
        console.error('Sending error response:', error);
        sendResponse({ success: false, error: error.message });
      });
    return true; // Keep channel open for async response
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
        const hasSession = !!extractSessionCookie(auth.authorization);
        sendResponse({ 
          success: true, 
          hasSession: hasSession,
          message: hasSession ? 'Session active' : 'No session found'
        });
      })
      .catch(error => {
        console.error('Check session error:', error);
        sendResponse({ 
          success: false, 
          hasSession: false,
          message: 'Error checking session'
        });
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
    // Message dari content script untuk store cookie
    if (request.cookie) {
      chrome.storage.sync.set({ 
        authorization: request.cookie,
        region: request.region || 'US',
        language: request.language || 'zh'
      }).then(() => {
        console.log('Cookie stored successfully');
        sendResponse({ success: true });
      }).catch(error => {
        console.error('Error storing cookie:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true;
    }
  }
  
  if (request.action === 'getUrlLogs') {
    // Return script execution tracker
    sendResponse({ 
      success: true, 
      logs: scriptExecutionTracker,
      totalLogs: scriptExecutionTracker.length
    });
    return true;
  }
  
  if (request.action === 'getScriptSource') {
    // Fetch script source code
    if (request.scriptUrl) {
      fetch(request.scriptUrl)
        .then(res => res.text())
        .then(sourceCode => {
          sendResponse({ success: true, sourceCode });
        })
        .catch(error => {
          sendResponse({ success: false, error: error.message });
        });
      return true;
    }
  }
  
  if (request.action === 'getAntiBotParams') {
    // Return cached anti-bot parameters
    sendResponse({ 
      success: true, 
      params: cachedAntiBotParams,
      isCached: !!cachedAntiBotParams.msToken
    });
    return true;
  }
  
  if (request.action === 'generateAntiBotParams') {
    // Generate new anti-bot parameters (force new generation)
    try {
      const params = generateAntiBotParams(true); // Force new generation
      console.log('🔄 Force generated new parameters');
      
      // Inject ke active tab untuk execute dari page context
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, {
            action: 'sendByteoversea',
            params: params
          }, (response) => {
            if (chrome.runtime.lastError) {
              console.error('Failed to inject:', chrome.runtime.lastError.message);
            } else {
              console.log('✅ Request injected to page context');
            }
          });
        }
      });
      
      sendResponse({ success: true, params });
    } catch (error) {
      sendResponse({ success: false, error: error.message });
    }
    return true;
  }
  
  if (request.action === 'clearLogs') {
    // Clear script logs
    scriptExecutionTracker.length = 0;
    sendResponse({ success: true, message: 'Logs cleared' });
    return true;
  }
  
  if (request.action === 'scriptExecutionDetected') {
    // Data dari content script
    const data = request.data;
    trackScriptExecution(data.url, data.type, data.stack);
    sendResponse({ success: true });
    return true;
  }
});

console.log('Kalodata Creator Scraper Background Service Worker loaded');

// ===== CREDENTIAL CAPTURE & SYNC =====
const LARAVEL_ENDPOINT = 'https://affiliate.nhi.co.id/api/credentials/sync';
let latestCredentials = null;
let findCredentials = {};  // Credentials khusus untuk /marketplace/find
let contactCredentials = {}; // Credentials khusus untuk /contact
let captureTimer = null;
let lastRequestData = {};
let lastShopId = null;

// Tab caching for performance
let cachedAffiliateTabs = [];
let tabCacheTime = 0;
const TAB_CACHE_DURATION = 5000; // Cache tabs for 5 seconds

// Get affiliate tabs with caching
async function getAffiliateTabs() {
  const now = Date.now();
  
  // Return cached tabs if still valid
  if (cachedAffiliateTabs.length > 0 && (now - tabCacheTime) < TAB_CACHE_DURATION) {
    console.log('⚡ Using cached affiliate tabs');
    return cachedAffiliateTabs;
  }
  
  // Query fresh tabs
  const tabs = await chrome.tabs.query({ 
    url: ['https://affiliate-id.tokopedia.com/*']
  });
  
  // Update cache
  cachedAffiliateTabs = tabs;
  tabCacheTime = now;
  
  console.log(`🔄 Refreshed tab cache (${tabs.length} tabs found)`);
  return tabs;
}

// ===== LARAVEL TASK EXECUTION SYSTEM =====
const LARAVEL_TASK_RESULT_ENDPOINT = 'https://affiliate.nhi.co.id/api/tiktok/execute/result';
const LARAVEL_TASK_POLL_ENDPOINT = 'https://affiliate.nhi.co.id/api/tiktok/execute/poll';
const SOCKET_IO_SERVER = 'http://localhost:3000';
const MAX_CONCURRENT_TASKS = 5; // Process up to 5 tasks simultaneously (for XHR tasks only)
const TASK_TIMEOUT = 120000; // 2 minutes timeout per task
const POLLING_INTERVAL = 3000; // Poll every 3 seconds for pending tasks
let taskQueue = []; // Queue for incoming tasks
let searchQueue = []; // Separate queue for DOM manipulation searches (MUST be sequential)
let activeTasks = new Map(); // Map of taskId -> Promise for active tasks
let isSearching = false; // Flag to prevent concurrent searches
let socketConnection = null;
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 10;
let pollingTimer = null; // Timer for task polling
let isPollingEnabled = true; // Flag to enable/disable polling
let pollingLogs = []; // Store polling history
let totalPolls = 0; // Total number of polls executed
const MAX_POLLING_LOGS = 20; // Keep last 20 polling logs

// Legacy variables (kept for compatibility)
let isExecutingTask = false;
let currentTask = null;

// Sync credentials ke Laravel
async function syncToLaravel(credentials) {
  try {
    const response = await fetch(LARAVEL_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials)
    });
    
    if (response.ok) {
      console.log('✅ Synced to Laravel:', credentials.shop_id);
    } else {
      console.error('❌ Sync failed:', response.status);
    }
  } catch (error) {
    console.error('❌ Sync error:', error.message);
  }
}

// ===== SOCKET.IO CONNECTION (Native WebSocket) =====
// Connect to Socket.IO server for real-time task execution
function connectToSocketIO() {
  if (socketConnection && socketConnection.readyState === WebSocket.OPEN) {
    console.log('⚠️ Socket.IO already connected');
    return;
  }
  
  try {
    console.log('🔌 Connecting to Socket.IO server:', SOCKET_IO_SERVER);
    
    // Socket.IO uses /socket.io/ path with transport=websocket
    const socketUrl = SOCKET_IO_SERVER.replace('http', 'ws') + '/socket.io/?EIO=4&transport=websocket';
    console.log('📡 WebSocket URL:', socketUrl);
    
    socketConnection = new WebSocket(socketUrl);
    
    socketConnection.onopen = () => {
      console.log('✅ Connected to Socket.IO server!');
      console.log('🔗 Connection state:', socketConnection.readyState);
      reconnectAttempts = 0;
      
      // Send initial connection packet (Socket.IO protocol)
      socketConnection.send('40'); // 4 = message, 0 = connect
      console.log('📤 Sent Socket.IO connect packet');
      
      // Join shop room if we have credentials
      if (latestCredentials && latestCredentials.shop_id) {
        // Delay join slightly to ensure Socket.IO handshake is complete
        setTimeout(() => {
          joinSocketIORoom(latestCredentials.shop_id);
        }, 100);
      } else {
        console.warn('⚠️ No credentials available yet - will join room after credentials captured');
      }
    };
    
    socketConnection.onmessage = async (event) => {
      const data = event.data;
      console.log('📨 Raw Socket.IO message:', data);
      
      // Socket.IO protocol: messages start with packet type
      if (data === '2') {
        // Ping - respond with pong
        console.log('🏓 Ping received, sending pong');
        socketConnection.send('3');
        return;
      }
      
      if (data.startsWith('42')) {
        // Event message
        try {
          const payload = JSON.parse(data.substring(2));
          const [eventName, eventData] = payload;
          
          console.log('📢 Socket.IO event received:', eventName);
          console.log('📦 Event data:', eventData);
          
          // Handle task:created event
          if (eventName === 'task:created' && eventData) {
            console.log('🎯 Task created event received!');
            console.log('Task ID:', eventData.task_id || eventData.id);
            console.log('URL:', eventData.url || eventData.request_url);
            
            const task = {
              id: eventData.task_id || eventData.id,
              request_url: eventData.url || eventData.request_url,
              request_method: eventData.method || 'POST',
              request_body: eventData.body || eventData.request_body,
              request_headers: eventData.headers || eventData.request_headers || {}
            };
            
            console.log('🔄 Prepared task object:', task);
            
            // Check if this is a search task (DOM manipulation)
            const isSearchTask = task.request_url && task.request_url.includes('/marketplace/find');
            
            if (isSearchTask) {
              // Search tasks MUST be sequential - add to separate queue
              searchQueue.push(task);
              console.log(`🔍 Search task ${task.id} added to SEARCH queue (${searchQueue.length} pending, searching: ${isSearching})`);
              
              // Start processing search queue
              processSearchQueue();
            } else {
              // Normal XHR tasks can be concurrent
              taskQueue.push(task);
              console.log(`📥 Task ${task.id} added to regular queue (${taskQueue.length} pending, ${activeTasks.size} active)`);
              
              // Start processing queue
              processTaskQueue();
            }
          }
        } catch (error) {
          console.error('❌ Error parsing Socket.IO message:', error);
          console.error('Raw data:', data);
        }
      } else if (data.startsWith('40')) {
        console.log('✅ Socket.IO connected (received connect ack)');
      } else {
        console.log('📋 Other Socket.IO packet:', data.substring(0, 50));
      }
    };
    
    socketConnection.onerror = (error) => {
      console.error('❌ Socket.IO error:', error);
    };
    
    socketConnection.onclose = () => {
      console.log('🔌 Socket.IO disconnected');
      socketConnection = null;
      
      // Reconnect with exponential backoff
      if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
        reconnectAttempts++;
        const delay = Math.min(1000 * Math.pow(2, reconnectAttempts), 30000);
        console.log(`🔄 Reconnecting in ${delay}ms (attempt ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})...`);
        setTimeout(connectToSocketIO, delay);
      } else {
        console.error('❌ Max reconnection attempts reached. Please reload extension.');
      }
    };
    
  } catch (error) {
    console.error('❌ Failed to connect to Socket.IO:', error);
  }
}

// Disconnect from Socket.IO
function disconnectFromSocketIO() {
  if (socketConnection) {
    socketConnection.close();
    socketConnection = null;
    console.log('🔌 Disconnected from Socket.IO');
  }
}

// ===== TASK POLLING SYSTEM =====
// Poll Laravel for pending tasks (alternative to Socket.IO)
async function pollForPendingTasks() {
  if (!isPollingEnabled) {
    console.log('⏸️ Polling is disabled');
    return;
  }
  
  totalPolls++;
  const pollStartTime = Date.now();
  
  try {
    console.log(`🔄 Poll #${totalPolls} - Polling for pending tasks from:`, LARAVEL_TASK_POLL_ENDPOINT);
    
    const response = await fetch(LARAVEL_TASK_POLL_ENDPOINT, {
      method: 'GET',
      headers: { 
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      mode: 'cors'
    });
    
    console.log('📡 Poll response status:', response.status, response.statusText);
    
    if (!response.ok) {
      console.error('❌ Poll request failed:', response.status, response.statusText);
      const errorText = await response.text();
      console.error('❌ Error response:', errorText.substring(0, 200));
      
      // Log error poll
      addPollingLog({
        pollNumber: totalPolls,
        timestamp: new Date().toISOString(),
        hasTask: false,
        error: `HTTP ${response.status}: ${response.statusText}`,
        duration: Date.now() - pollStartTime
      });
      return;
    }
    
    const data = await response.json();
    console.log('📥 Poll response data:', data);
    
    if (data.has_task && data.task) {
      console.log(`✅ Poll #${totalPolls} - Found pending task!`, {
        id: data.task.id,
        shop_id: data.task.shop_id,
        url: data.task.request?.url?.substring(0, 80) + '...',
        method: data.task.request?.method
      });
      
      // Log successful poll with task
      addPollingLog({
        pollNumber: totalPolls,
        timestamp: new Date().toISOString(),
        hasTask: true,
        taskId: data.task.id,
        taskUrl: data.task.request?.url,
        duration: Date.now() - pollStartTime
      });
      
      const task = {
        id: data.task.id,
        request_url: data.task.request.url,
        request_method: data.task.request.method || 'POST',
        request_body: data.task.request.body,
        request_headers: data.task.request.headers || {}
      };
      
      // Check if this is a search task (DOM manipulation)
      const isSearchTask = task.request_url && task.request_url.includes('/marketplace/find');
      
      if (isSearchTask) {
        // Search tasks MUST be sequential - add to separate queue
        searchQueue.push(task);
        console.log(`🔍 Search task ${task.id} added to SEARCH queue (${searchQueue.length} pending, searching: ${isSearching})`);
        
        // Start processing search queue
        processSearchQueue();
      } else {
        // Normal XHR tasks can be concurrent
        taskQueue.push(task);
        console.log(`📥 Task ${task.id} added to regular queue (${taskQueue.length} pending, ${activeTasks.size} active)`);
        
        // Start processing queue
        processTaskQueue();
      }
    } else {
      console.log(`✅ Poll #${totalPolls} - No pending tasks (has_task:`, data.has_task, ')');
      
      // Log poll with no tasks
      addPollingLog({
        pollNumber: totalPolls,
        timestamp: new Date().toISOString(),
        hasTask: false,
        duration: Date.now() - pollStartTime
      });
    }
    
  } catch (error) {
    console.error(`❌ Poll #${totalPolls} - Error polling for tasks:`, error.message);
    console.error('❌ Stack:', error.stack);
    
    // Log error poll
    addPollingLog({
      pollNumber: totalPolls,
      timestamp: new Date().toISOString(),
      hasTask: false,
      error: error.message,
      duration: Date.now() - pollStartTime
    });
  }
}

// Add polling log entry
function addPollingLog(logEntry) {
  pollingLogs.unshift(logEntry);
  
  // Limit logs
  if (pollingLogs.length > MAX_POLLING_LOGS) {
    pollingLogs = pollingLogs.slice(0, MAX_POLLING_LOGS);
  }
}

// Start polling for tasks
function startTaskPolling() {
  if (pollingTimer) {
    console.log('⚠️ Polling already started');
    return;
  }
  
  console.log(`🚀 Starting task polling every ${POLLING_INTERVAL}ms`);
  console.log(`📡 Polling endpoint: ${LARAVEL_TASK_POLL_ENDPOINT}`);
  isPollingEnabled = true;
  
  // Initial poll immediately
  console.log('🔄 Running initial poll...');
  pollForPendingTasks();
  
  // Set up interval
  pollingTimer = setInterval(() => {
    pollForPendingTasks();
  }, POLLING_INTERVAL);
  
  console.log('✅ Polling timer set up successfully');
}

// Stop polling for tasks
function stopTaskPolling() {
  if (pollingTimer) {
    clearInterval(pollingTimer);
    pollingTimer = null;
    isPollingEnabled = false;
    console.log('⏹️ Task polling stopped');
  }
}

// Join Socket.IO room with shop_id
function joinSocketIORoom(shopId) {
  console.log('🔄 Attempting to join Socket.IO room...', {
    shopId,
    hasSocket: !!socketConnection,
    readyState: socketConnection?.readyState,
    OPEN: WebSocket.OPEN
  });
  
  if (!socketConnection || socketConnection.readyState !== WebSocket.OPEN) {
    console.warn('⚠️ Cannot join room - Socket not connected', {
      hasSocket: !!socketConnection,
      readyState: socketConnection?.readyState,
      expected: WebSocket.OPEN
    });
    return false;
  }
  
  if (!shopId) {
    console.warn('⚠️ Cannot join room - No shop_id provided');
    return false;
  }
  
  const joinMessage = '42' + JSON.stringify(['join:shop', shopId]);
  socketConnection.send(joinMessage);
  console.log('🏠 Joined Socket.IO room:', shopId);
  return true;
}

// Process SEARCH queue sequentially (ONE AT A TIME)
let searchQueueProcessing = false; // Additional lock to prevent multiple processSearchQueue calls

async function processSearchQueue() {
  console.log(`🔍 processSearchQueue called (queue: ${searchQueue.length}, searching: ${isSearching}, processing: ${searchQueueProcessing})`);
  
  // CRITICAL: Prevent multiple simultaneous calls to processSearchQueue
  if (searchQueueProcessing) {
    console.log(`⏸️ Search queue already being processed, skipping duplicate call`);
    return;
  }
  
  // Only process if not already searching
  if (isSearching || searchQueue.length === 0) {
    console.log(`⏸️ Search queue paused (searching: ${isSearching}, queue: ${searchQueue.length})`);
    return;
  }
  
  searchQueueProcessing = true; // Lock the queue processor
  
  while (searchQueue.length > 0 && !isSearching) {
    // Take first task from search queue
    const task = searchQueue.shift();
    if (!task) break;
    
    console.log(`🔍 Starting SEQUENTIAL search task ${task.id} (${searchQueue.length} remaining in queue)`);
    isSearching = true; // Lock search
    
    try {
      const result = await executeTaskWithTimeout(task);
      console.log(`✅ Search task ${task.id} completed successfully`);
    } catch (error) {
      console.error(`❌ Search task ${task.id} failed:`, error.message);
    } finally {
      isSearching = false; // Unlock search
      console.log(`🏁 Search task ${task.id} finished, unlocking search`);
    }
  }
  
  searchQueueProcessing = false; // Unlock the queue processor
  console.log(`✅ Search queue processing complete (remaining: ${searchQueue.length})`);
}

// Process task queue concurrently (for non-search tasks)
async function processTaskQueue() {
  console.log(`🔄 processTaskQueue called (queue: ${taskQueue.length}, active: ${activeTasks.size})`);
  
  // Start new tasks up to MAX_CONCURRENT_TASKS
  while (taskQueue.length > 0 && activeTasks.size < MAX_CONCURRENT_TASKS) {
    const task = taskQueue.shift();
    if (!task) break;
    
    console.log(`⚡ Starting task ${task.id} (${activeTasks.size + 1}/${MAX_CONCURRENT_TASKS} active, ${taskQueue.length} queued)`);
    
    // Create wrapper function for task execution
    const executeTask = async () => {
      try {
        console.log(`🚀 Executing task ${task.id}`);
        const result = await executeTaskWithTimeout(task);
        console.log(`✅ Task ${task.id} completed successfully`);
        return { taskId: task.id, success: true, result };
      } catch (error) {
        console.error(`❌ Task ${task.id} failed:`, error.message);
        return { taskId: task.id, success: false, error: error.message };
      } finally {
        // Remove from active tasks
        activeTasks.delete(task.id);
        console.log(`🏁 Task ${task.id} finished and removed from active tasks`);
        console.log(`📊 Queue status: ${activeTasks.size} active, ${taskQueue.length} queued`);
        
        // Update legacy variables
        if (activeTasks.size === 0) {
          isExecutingTask = false;
          currentTask = null;
          console.log(`✅ All tasks completed`);
        }
        
        // CRITICAL: Process next task immediately
        if (taskQueue.length > 0) {
          console.log(`🔄 Task ${task.id} done, processing next task immediately...`);
          // Use microtask to avoid blocking
          Promise.resolve().then(() => processTaskQueue()).catch(err => {
            console.error('❌ Error processing next task:', err);
          });
        } else {
          console.log(`✅ No more tasks in queue`);
        }
      }
    };
    
    // Start task execution (don't await - let it run in background)
    const taskPromise = executeTask();
    
    // Add to active tasks
    activeTasks.set(task.id, taskPromise);
    
    // Update legacy variables for first task
    if (activeTasks.size === 1) {
      isExecutingTask = true;
      currentTask = task;
    }
  }
  
  console.log(`✅ processTaskQueue finished (queue: ${taskQueue.length}, active: ${activeTasks.size})`);
}

// Execute task with timeout wrapper
async function executeTaskWithTimeout(task) {
  console.log(`⏱️ Starting task ${task.id} with ${TASK_TIMEOUT}ms timeout`);
  
  try {
    // Execute task with timeout
    const result = await Promise.race([
      executeTaskInBrowser(task),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error(`Task timeout after ${TASK_TIMEOUT}ms`)), TASK_TIMEOUT)
      )
    ]);
    
    console.log(`✅ Task ${task.id} execution completed, sending success result...`);
    
    // CRITICAL: Wait for sendTaskResult to complete before continuing
    await sendTaskResult(task.id, { success: true, data: result }, null);
    
    console.log(`📤 Task ${task.id} result sent successfully`);
    return result;
    
  } catch (error) {
    console.error(`❌ Task ${task.id} execution failed:`, error.message);
    
    // CRITICAL: Wait for error result to be sent
    await sendTaskResult(task.id, { success: false, error: error.message }, null);
    
    console.log(`📤 Task ${task.id} error result sent`);
    throw error;
  }
}

// Wait for fresh token from ByteOversea (optional helper)
async function waitForFreshToken(maxWaitMs = 3000) {
  const startTime = Date.now();
  const initialToken = latestCredentials.msToken;
  
  console.log('⏳ Waiting for fresh token from ByteOversea...');
  
  while (Date.now() - startTime < maxWaitMs) {
    // Check if token has been updated
    if (latestCredentials.msToken !== initialToken) {
      console.log('✅ Fresh token detected!');
      return true;
    }
    
    // Wait 100ms before checking again
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  
  console.log('⏰ Timeout waiting for fresh token, using current token');
  return false;
}

// Execute task di browser context (bypass anti-bot)
async function executeTaskInBrowser(task) {
  console.group('🚀 Executing task in browser via affiliate tab');
  console.log('Task ID:', task.id);
  console.log('URL:', task.request_url);
  console.log('Method:', task.request_method);
  console.log('Body:', task.request_body);
  console.groupEnd();
  
  // Parse request body untuk cek apakah ini search request
  let parsedBody = null;
  try {
    const bodyStr = typeof task.request_body === 'string' ? task.request_body : JSON.stringify(task.request_body);
    parsedBody = JSON.parse(bodyStr);
    console.log('📝 Parsed body:', parsedBody);
  } catch (e) {
    console.log('⚠️ Failed to parse body:', e.message);
  }
  
  // Jika ada "query" di body dan URL contains /marketplace/find, use DOM manipulation
  const shouldUseDomManipulation = 
    parsedBody && 
    parsedBody.query && 
    task.request_url.includes('/marketplace/find');
  
  console.log('🔍 DOM Manipulation check:', {
    hasParsedBody: !!parsedBody,
    hasQuery: !!parsedBody?.query,
    urlMatch: task.request_url.includes('/marketplace/find'),
    shouldUse: shouldUseDomManipulation
  });
  
  if (shouldUseDomManipulation) {
    console.log('🔄 Using DOM manipulation strategy for search query:', parsedBody.query);
    
    // Add small delay between tasks to ensure page is ready
    // This prevents race conditions when multiple tasks execute sequentially
    await new Promise(resolve => setTimeout(resolve, 1000));
    console.log('✅ Pre-task delay completed');
    
    // Find or navigate to TikTok Affiliate Creator Connection page
    let tabs = await chrome.tabs.query({ 
      url: ['https://affiliate-id.tokopedia.com/connection/creator?shop_region=ID']
    });
    
    // If tab not found on correct URL, find any affiliate tab and navigate it
    if (tabs.length === 0) {
      console.log('⚠️ Creator connection page not open, looking for any affiliate tab...');
      tabs = await chrome.tabs.query({ 
        url: ['https://affiliate-id.tokopedia.com/*']
      });
      
      if (tabs.length === 0) {
        throw new Error('TikTok Affiliate tab not found. Please open https://affiliate-id.tokopedia.com');
      }
      
      const affiliateTab = tabs[0];
      console.log('🔄 Navigating tab', affiliateTab.id, 'to creator connection page...');
      
      // Navigate to correct URL
      await chrome.tabs.update(affiliateTab.id, {
        url: 'https://affiliate-id.tokopedia.com/connection/creator?shop_region=ID'
      });
      
      // Wait for page to load
      await new Promise((resolve) => {
        let timeoutId;
        
        const listener = (tabId, changeInfo) => {
          if (tabId === affiliateTab.id && changeInfo.status === 'complete') {
            chrome.tabs.onUpdated.removeListener(listener);
            clearTimeout(timeoutId);
            console.log('✅ Page loaded successfully');
            
            // Additional wait to ensure content script is injected
            setTimeout(resolve, 2000);
          }
        };
        
        chrome.tabs.onUpdated.addListener(listener);
        
        // Timeout after 15 seconds
        timeoutId = setTimeout(() => {
          chrome.tabs.onUpdated.removeListener(listener);
          console.log('⏰ Page load timeout, proceeding anyway...');
          resolve();
        }, 15000);
      });
      
      // Re-query to get updated tab
      tabs = await chrome.tabs.query({ 
        url: ['https://affiliate-id.tokopedia.com/connection/creator?shop_region=ID']
      });
    }
    
    if (tabs.length === 0) {
      throw new Error('Failed to navigate to creator connection page');
    }
    
    const affiliateTab = tabs[0];
    console.log('✅ Using affiliate tab:', affiliateTab.id);
    
    // Make sure the tab is active (bring to front)
    await chrome.tabs.update(affiliateTab.id, { active: true });
    console.log('✅ Tab activated');
    
    // CRITICAL: Inject and verify page context helper
    console.log('🔍 Verifying page context helper...');
    try {
      // Check if scripts already loaded
      const checkResult = await chrome.scripting.executeScript({
        target: { tabId: affiliateTab.id },
        func: () => ({
          contentLoaded: window.__EXTENSION_CONTENT_LOADED__ || false,
          helperLoaded: window.__PAGE_CONTEXT_HELPER_LOADED__ || false
        })
      });
      
      const scriptsStatus = checkResult[0]?.result || {};
      console.log('📊 Scripts status:', scriptsStatus);
      
      // 1. Inject content script if not loaded
      if (!scriptsStatus.contentLoaded) {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: affiliateTab.id },
            files: ['content.js']
          });
          console.log('✅ Content script injected');
        } catch (e) {
          console.warn('⚠️ Content script injection error:', e.message);
        }
      } else {
        console.log('⚡ Content script already loaded');
      }
      
      // 2. Inject page-context-helper if not loaded
      if (!scriptsStatus.helperLoaded) {
        await chrome.scripting.executeScript({
          target: { tabId: affiliateTab.id },
          files: ['page-context-helper.js']
        });
        console.log('✅ Page context helper injected');
      } else {
        console.log('⚡ Page context helper already loaded');
      }
      
      // Wait for initialization
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Verify interceptor is ready
      const verifyResult = await chrome.scripting.executeScript({
        target: { tabId: affiliateTab.id },
        func: () => {
          return {
            hasInterceptor: typeof window.__EXTENSION_XHR_INTERCEPTOR__ !== 'undefined',
            isListening: window.__EXTENSION_XHR_INTERCEPTOR__?.isListening || false,
            hasSearchInput: !!document.querySelector('input[data-tid="m4b_input_search"]')
          };
        }
      });
      
      const pageState = verifyResult[0]?.result;
      console.log('📊 Page state:', pageState);
      
      if (!pageState?.hasInterceptor || !pageState?.isListening) {
        throw new Error('XHR Interceptor not ready - check page context helper');
      }
      
      if (!pageState?.hasSearchInput) {
        throw new Error('Search input not found - ensure you are on Creator Connection page');
      }
      
      console.log('✅ All systems ready (Interceptor: active, Input: found)');
      
    } catch (verifyError) {
      console.error('❌ Verification failed:', verifyError);
      throw new Error(`Page not ready: ${verifyError.message}`);
    }
    
    // Wait to ensure content script is ready and previous operation completed
    await new Promise(resolve => setTimeout(resolve, 1000));
    console.log('✅ Proceeding with search...');
    
    // Check if content script is already loaded before injecting
    let contentScriptLoaded = false;
    try {
      const checkResult = await chrome.scripting.executeScript({
        target: { tabId: affiliateTab.id },
        func: () => window.__EXTENSION_CONTENT_LOADED__ || false
      });
      contentScriptLoaded = checkResult[0]?.result || false;
      console.log('📊 Content script already loaded:', contentScriptLoaded);
    } catch (e) {
      console.log('ℹ️ Could not check content script status:', e.message);
    }
    
    // CRITICAL: Only inject if not already loaded
    if (!contentScriptLoaded) {
      console.log('🔄 Injecting content script (first time)...');
      try {
        await chrome.scripting.executeScript({
          target: { tabId: affiliateTab.id },
          files: ['content.js']
        });
        console.log('✅ Content script injected');
        
        // Wait for initialization
        await new Promise(resolve => setTimeout(resolve, 1500));
        console.log('✅ Content script initialization complete');
      } catch (injectErr) {
        console.error('❌ Content script injection failed:', injectErr.message);
        throw new Error(`Failed to inject content script: ${injectErr.message}`);
      }
    } else {
      console.log('⚡ Content script already loaded, skipping injection');
    }
    
    // Execute DOM manipulation in tab with robust retry
    return new Promise(async (resolve, reject) => {
      console.log('📤 Sending triggerSearch message to tab for query:', parsedBody.query);
      
      let attempts = 0;
      const maxAttempts = 2;
      
      const attemptSearch = async () => {
        attempts++;
        console.log(`🔄 Search attempt ${attempts}/${maxAttempts} for query: ${parsedBody.query}`);
        
        return new Promise((attemptResolve, attemptReject) => {
          const timeout = setTimeout(() => {
            attemptReject(new Error(`Attempt ${attempts} timeout after 35 seconds`));
          }, 35000); // 35 second timeout per attempt
          
          // FALLBACK: Use executeScript directly if sendMessage might fail
          const useFallback = attempts > 1; // Use fallback on retry
          
          if (useFallback) {
            console.log('🔧 Using executeScript fallback (sendMessage failed on previous attempt)');
            clearTimeout(timeout);
            
            // Execute search function directly in page context
            chrome.scripting.executeScript({
              target: { tabId: affiliateTab.id },
              func: (searchQuery) => {
                return new Promise((resolve, reject) => {
                  // Find the global executeSearch function
                  if (typeof window.executeSearchDirect === 'function') {
                    window.executeSearchDirect(searchQuery, (result) => {
                      if (result.success) {
                        resolve(result.data);
                      } else {
                        reject(new Error(result.error));
                      }
                    });
                  } else {
                    reject(new Error('executeSearchDirect not found - content script not loaded'));
                  }
                });
              },
              args: [parsedBody.query]
            }).then(results => {
              if (results && results[0]) {
                console.log('✅ Fallback executeScript succeeded');
                attemptResolve(results[0].result);
              } else {
                attemptReject(new Error('No result from executeScript'));
              }
            }).catch(err => {
              console.error('❌ Fallback executeScript failed:', err);
              attemptReject(err);
            });
            
            return; // Skip sendMessage
          }
          
          // Normal sendMessage approach
          chrome.tabs.sendMessage(
            affiliateTab.id,
            { action: 'triggerSearch', params: { query: parsedBody.query } },
            (response) => {
              clearTimeout(timeout);
              
              if (chrome.runtime.lastError) {
                console.error(`❌ Attempt ${attempts} communication error:`, chrome.runtime.lastError.message);
                attemptReject(new Error(chrome.runtime.lastError.message));
                return;
              }
              
              if (!response) {
                attemptReject(new Error('No response from tab'));
                return;
              }
              
              if (response.success) {
                console.log(`✅ Attempt ${attempts} succeeded:`, response.data);
                attemptResolve(response.data);
              } else {
                console.error(`❌ Attempt ${attempts} failed:`, response.error);
                attemptReject(new Error(response.error || 'Unknown error'));
              }
            }
          );
        });
      };
      
      // Try multiple attempts with exponential backoff
      for (let i = 0; i < maxAttempts; i++) {
        try {
          const result = await attemptSearch();
          console.log('✅ Search successful on attempt', i + 1);
          resolve(result);
          return; // Success - exit
        } catch (error) {
          console.error(`❌ Attempt ${i + 1} failed:`, error.message);
          
          if (i < maxAttempts - 1) {
            // Not last attempt - wait and retry
            const waitTime = 2000 * (i + 1); // Exponential: 2s, 4s
            console.log(`⏳ Waiting ${waitTime}ms before retry...`);
            await new Promise(resolve => setTimeout(resolve, waitTime));
            
            // DON'T re-inject - content script already loaded
            console.log('🔄 Retrying with existing content script...');
          } else {
            // Last attempt failed - reject with detailed error
            const finalError = new Error(
              `All ${maxAttempts} attempts failed for query "${parsedBody.query}". ` +
              `Last error: ${error.message}. ` +
              `Check if search input exists and page is fully loaded.`
            );
            console.error('❌ Final failure:', finalError.message);
            reject(finalError);
          }
        }
      }
    });
  }
  
  // Normal XHR execution flow (fallback)
  console.log('📡 Using normal XHR execution');
  
  // No delay needed - credentials are already captured
  console.log('⚡ Executing immediately with captured credentials');
  
  // Tentukan credentials mana yang dipakai based on URL dengan age check
  let credentialsToUse = latestCredentials;
  const now = Date.now();
  const MAX_TOKEN_AGE = 1800000; // 30 minutes
  
  if (task.request_url.includes('/marketplace/find') && findCredentials.msToken) {
    const tokenAge = findCredentials.captured_at ? now - new Date(findCredentials.captured_at).getTime() : Infinity;
    if (tokenAge < MAX_TOKEN_AGE) {
      credentialsToUse = findCredentials;
      console.log(`🔍 Using FIND credentials (age: ${Math.floor(tokenAge/1000)}s)`);
    } else {
      console.log(`⚠️ FIND credentials too old (${Math.floor(tokenAge/60000)} min), using latest`);
    }
  } else if (task.request_url.includes('/contact') && contactCredentials.msToken) {
    const tokenAge = contactCredentials.captured_at ? now - new Date(contactCredentials.captured_at).getTime() : Infinity;
    if (tokenAge < MAX_TOKEN_AGE) {
      credentialsToUse = contactCredentials;
      console.log(`📞 Using CONTACT credentials (age: ${Math.floor(tokenAge/1000)}s)`);
    } else {
      console.log(`⚠️ CONTACT credentials too old (${Math.floor(tokenAge/60000)} min), using latest`);
    }
  } else {
    console.log('🔄 Using latest credentials (fallback)');
  }
  
  // Get latest credentials
  if (!credentialsToUse || !credentialsToUse.shop_id) {
    throw new Error('No credentials available. Please capture credentials first.');
  }
  
  // Find TikTok Affiliate tab (cached for performance)
  const tabs = await getAffiliateTabs();
  
  if (tabs.length === 0) {
    throw new Error('TikTok Affiliate tab not found. Please open https://affiliate-id.tokopedia.com');
  }
  
  const affiliateTab = tabs[0];
  console.log('✅ Using affiliate tab:', affiliateTab.id);
  
  // Build request parameters with credentials
  const requestParams = {
    url: task.request_url,
    method: task.request_method || 'POST',
    body: task.request_body,
    credentials: {
      shop_id: credentialsToUse.shop_id,
      shop_region: credentialsToUse.shop_region || 'ID',
      msToken: credentialsToUse.msToken,
      x_bogus: credentialsToUse.x_bogus,
      x_gnarly: credentialsToUse.x_gnarly,
      fp: credentialsToUse.fp
    }
  };
  
  console.log('📤 Sending task to affiliate tab...');
  
  // Execute in tab context (bypass anti-bot!)
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(
      affiliateTab.id,
      { action: 'executeFetch', params: requestParams },
      (response) => {
        if (chrome.runtime.lastError) {
          console.error('❌ Tab communication error:', chrome.runtime.lastError.message);
          reject(new Error('Failed to communicate with affiliate tab: ' + chrome.runtime.lastError.message));
          return;
        }
        
        if (!response) {
          reject(new Error('No response from affiliate tab'));
          return;
        }
        
        if (response.success) {
          console.log('✅ Got result from tab:', response.data);
          resolve(response.data);
        } else {
          console.error('❌ Tab execution failed:', response.error);
          reject(new Error(response.error || 'Tab execution failed'));
        }
      }
    );
  });
}

// Send task result back to Laravel
async function sendTaskResult(taskId, result, error) {
  console.log(`📤 sendTaskResult called for task ${taskId}`);
  
  try {
    // Laravel expects: { task_id, result: { success, data/error } }
    const payload = {
      task_id: taskId,
      result: result || { success: false, error: error || 'Unknown error' }
    };
    
    console.log(`📦 Sending to Laravel:`, {
      task_id: taskId,
      success: payload.result.success,
      hasData: !!payload.result.data,
      hasError: !!payload.result.error
    });
    
    const response = await fetch(LARAVEL_TASK_RESULT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    
    console.log('📥 Laravel HTTP status:', response.status, response.statusText);
    
    let responseData = null;
    try {
      const responseText = await response.text();
      console.log('📥 Laravel raw response:', responseText.substring(0, 200));
      responseData = JSON.parse(responseText);
      console.log('📥 Laravel response:', responseData);
    } catch (parseError) {
      console.error('❌ Failed to parse Laravel response:', parseError.message);
      console.error('❌ Response was not valid JSON');
    }
    
    if (response.ok) {
      console.log('✅ Result sent successfully to Laravel');
      console.log('✅ Laravel confirms:', responseData?.message || 'OK');
      
      // Broadcast via Socket.IO untuk real-time update
      try {
        const socketPayload = {
          shop_id: latestCredentials.shop_id || 1,
          task_id: taskId,
          data: result || { success: false, error: error || 'Unknown error' }
        };
        
        await fetch('http://localhost:3000/broadcast/task-completed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(socketPayload)
        });
        
        console.log('📡 Broadcasted to Socket.IO');
      } catch (socketErr) {
        console.warn('⚠️ Socket.IO broadcast failed:', socketErr.message);
      }
    } else {
      console.error('❌ Failed to send result to Laravel');
      console.error('❌ Status:', response.status, response.statusText);
      console.error('❌ Response:', responseData);
    }
  } catch (error) {
    console.error('❌ Error sending result to Laravel:', error);
    console.error('❌ Error details:', error.message);
    console.error('❌ Stack:', error.stack);
  }
}

// Polling removed - using Socket.IO real-time execution instead

// Start auto-capture dari TikTok Affiliate pages
function startCredentialCapture() {
  if (captureTimer) return;
  
  console.log('⏰ Starting credential capture every 1 second');
  
  captureTimer = setInterval(async () => {
    const tabs = await chrome.tabs.query({ 
      url: ['https://affiliate-id.tokopedia.com/*', 'https://*.tiktok.com/*']
    });
    
    if (tabs.length === 0) return;
    
    for (const tab of tabs) {
      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            const urlParams = new URLSearchParams(window.location.search);
            const shopId = urlParams.get('shop_id') || urlParams.get('oec_seller_id');
            
            // Try to get from page elements
            let shopIdFromPage = null;
            const elements = document.querySelectorAll('[data-shop-id], [data-seller-id]');
            for (const el of elements) {
              shopIdFromPage = el.getAttribute('data-shop-id') || el.getAttribute('data-seller-id');
              if (shopIdFromPage) break;
            }
            
            const finalShopId = shopId || shopIdFromPage;
            if (!finalShopId) return null;
            
            return {
              shop_id: finalShopId,
              shop_region: urlParams.get('shop_region') || 'ID',
              cookies: document.cookie,
              page_url: window.location.href,
              captured_at: new Date().toISOString()
            };
          }
        });
        
        if (results?.[0]?.result) {
          const data = results[0].result;
          
          // Update latestCredentials
          const previousShopId = latestCredentials?.shop_id;
          latestCredentials = {
            ...data,
            msToken: lastRequestData.msToken || '',
            x_bogus: lastRequestData.x_bogus || '',
            x_gnarly: lastRequestData.x_gnarly || '',
            fp: lastRequestData.fp || ''
          };
          
          console.log('✅ Credentials captured:', latestCredentials.shop_id);
          await syncToLaravel(latestCredentials);
          
          // Auto-join Socket.IO room if connected
          console.log('🔄 Now calling joinSocketIORoom...');
          joinSocketIORoom(latestCredentials.shop_id);
        }
      } catch (e) {
        console.error('❌ Error in credential capture:', e);
      }
    }
  }, 1000);
}

// Message handler untuk getCredentials
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getCredentials') {
    sendResponse({ credentials: latestCredentials });
    return true;
  }
  
  // ... existing handlers below
});

// Web Request Listener dengan Initiator tracking
if (chrome.webRequest && chrome.webRequest.onBeforeRequest) {
  // Listener untuk capture request details
  chrome.webRequest.onBeforeRequest.addListener(
    (details) => {
      try {
        const url = details.url;
        
        // Track byteoversea URLs
        if (url.includes('mssdk-sg.byteoversea.com') || 
            url.includes('byteoversea.com')) {
          
          console.log('🔍 Captured ByteOversea request:', url);
          
          // Extract parameters
          const urlObj = new URL(url);
          if (urlObj.searchParams.get('msToken')) {
            cachedAntiBotParams.msToken = urlObj.searchParams.get('msToken');
            cachedAntiBotParams.lastUpdated = new Date().toISOString();
          }
          if (urlObj.searchParams.get('X-Bogus')) {
            cachedAntiBotParams.xBogus = urlObj.searchParams.get('X-Bogus');
          }
          if (urlObj.searchParams.get('X-Gnarly')) {
            cachedAntiBotParams.xGnarly = urlObj.searchParams.get('X-Gnarly');
          }
          
          // Track script execution
          trackScriptExecution(
            url,
            details.initiator || 'Unknown',
            new Error().stack
          );
          
          // Inject script ke tab untuk capture stack trace asli
          if (details.tabId && details.tabId > 0) {
            chrome.tabs.sendMessage(details.tabId, {
              action: 'captureStackTrace',
              url: url
            }).catch(() => {});
          }
        }
        
        // Capture credentials dari TikTok Affiliate API
        if (url.includes('affiliate-id.tokopedia.com/api')) {
          const urlObj = new URL(url);
          
          // Extract shop/seller ID
          if (urlObj.searchParams.has('shop_id')) {
            lastShopId = urlObj.searchParams.get('shop_id');
            console.log('✅ Captured shop_id:', lastShopId);
          }
          if (urlObj.searchParams.has('oec_seller_id')) {
            lastShopId = urlObj.searchParams.get('oec_seller_id');
            console.log('✅ Captured oec_seller_id:', lastShopId);
          }
          
          // Extract anti-bot params
          if (urlObj.searchParams.has('msToken')) {
            lastRequestData.msToken = urlObj.searchParams.get('msToken');
            console.log('✅ Captured msToken:', lastRequestData.msToken.substring(0, 30) + '...');
          }
          if (urlObj.searchParams.has('X-Bogus')) {
            lastRequestData.x_bogus = urlObj.searchParams.get('X-Bogus');
            console.log('✅ Captured X-Bogus:', lastRequestData.x_bogus);
          }
          if (urlObj.searchParams.has('X-Gnarly')) {
            lastRequestData.x_gnarly = urlObj.searchParams.get('X-Gnarly');
            console.log('✅ Captured X-Gnarly:', lastRequestData.x_gnarly.substring(0, 30) + '...');
          }
          if (urlObj.searchParams.has('fp')) {
            lastRequestData.fp = urlObj.searchParams.get('fp');
            console.log('✅ Captured fp:', lastRequestData.fp);
          }
          if (urlObj.searchParams.has('shop_region')) {
            lastRequestData.shop_region = urlObj.searchParams.get('shop_region');
          }
        }
      } catch (error) {
        console.error('Error in web request listener:', error);
      }
    },
    { 
      urls: [
        '*://mssdk-sg.byteoversea.com/*',
        '*://*.byteoversea.com/*',
        '*://affiliate-id.tokopedia.com/*'
      ] 
    }
  );
  
  // Listener untuk capture headers (cookies) dan build final credentials
  chrome.webRequest.onBeforeSendHeaders.addListener(
    async (details) => {
      try {
        if (details.url.includes('affiliate-id.tokopedia.com/api')) {
          const urlObj = new URL(details.url);
          
          // Capture cookies from headers
          if (details.requestHeaders) {
            for (const header of details.requestHeaders) {
              if (header.name.toLowerCase() === 'cookie') {
                lastRequestData.cookies = header.value;
                console.log('✅ Captured cookies:', header.value.length, 'chars');
              }
            }
          }
          
          // Build final credentials jika sudah ada shop_id
          if (lastShopId && lastRequestData.msToken) {
            const credentials = {
              shop_id: lastShopId,
              shop_region: lastRequestData.shop_region || 'ID',
              msToken: lastRequestData.msToken,
              x_bogus: lastRequestData.x_bogus || '',
              x_gnarly: lastRequestData.x_gnarly || '',
              fp: lastRequestData.fp || '',
              cookies: lastRequestData.cookies || '',
              page_url: urlObj.href,
              captured_at: new Date().toISOString()
            };
            
            // Simpan ke storage yang sesuai berdasarkan endpoint
            if (details.url.includes('/marketplace/find')) {
              findCredentials = credentials;
              console.log('🔍 FIND CREDENTIALS CAPTURED:', {
                shop_id: findCredentials.shop_id,
                msToken: findCredentials.msToken.substring(0, 30) + '...',
                x_bogus: findCredentials.x_bogus,
                url: details.url.substring(0, 100) + '...'
              });
            } else if (details.url.includes('/contact')) {
              contactCredentials = credentials;
              console.log('📞 CONTACT CREDENTIALS CAPTURED');
            }
            
            // Tetap update latestCredentials untuk backward compatibility
            latestCredentials = {
              shop_id: lastShopId,
              shop_region: lastRequestData.shop_region || 'ID',
              msToken: lastRequestData.msToken,
              x_bogus: lastRequestData.x_bogus || '',
              x_gnarly: lastRequestData.x_gnarly || '',
              fp: lastRequestData.fp || '',
              cookies: lastRequestData.cookies || '',
              page_url: urlObj.href,
              captured_at: new Date().toISOString()
            };
            
            console.log('🎉 FULL CREDENTIALS BUILT:', {
              shop_id: latestCredentials.shop_id,
              msToken: latestCredentials.msToken.substring(0, 30) + '...',
              x_bogus: latestCredentials.x_bogus,
              cookies: latestCredentials.cookies.length + ' chars'
            });
            
            await syncToLaravel(latestCredentials);
            console.log('📍 About to join Socket.IO room with shop_id:', latestCredentials.shop_id);
            console.log('📍 joinSocketIORoom function exists:', typeof joinSocketIORoom);
            joinSocketIORoom(latestCredentials.shop_id);
            console.log('📍 After joinSocketIORoom call');
          }
        }
      } catch (error) {
        console.error('Error in header listener:', error);
      }
    },
    { urls: ['*://affiliate-id.tokopedia.com/*'] },
    ['requestHeaders', 'extraHeaders']
  );
  
  // CRITICAL: Listener untuk capture RESPONSE HEADERS dari ByteOversea SDK
  // ByteOversea return fresh msToken di response header "x-ms-token"
  chrome.webRequest.onHeadersReceived.addListener(
    (details) => {
      try {
        const url = details.url;
        
        // Check if this is ByteOversea SDK response
        if (url.includes('mssdk-sg.byteoversea.com/web/report')) {
          console.log('🎯 ByteOversea SDK Response detected');
          
          // Extract x-ms-token from response headers
          if (details.responseHeaders) {
            for (const header of details.responseHeaders) {
              if (header.name.toLowerCase() === 'x-ms-token') {
                const freshToken = header.value;
                console.log('🆕 FRESH msToken from ByteOversea:', freshToken.substring(0, 30) + '...');
                
                // Update cached token
                lastRequestData.msToken = freshToken;
                cachedAntiBotParams.msToken = freshToken;
                cachedAntiBotParams.lastUpdated = new Date().toISOString();
                
                // If we have shop_id, update ALL credential stores immediately
                if (lastShopId) {
                  // Update latestCredentials
                  latestCredentials.msToken = freshToken;
                  latestCredentials.captured_at = new Date().toISOString();
                  
                  // Update findCredentials (for /marketplace/find)
                  if (findCredentials.shop_id) {
                    findCredentials.msToken = freshToken;
                    findCredentials.captured_at = new Date().toISOString();
                    console.log('🔍 Updated FIND credentials with fresh msToken');
                  }
                  
                  // Update contactCredentials (for /contact)
                  if (contactCredentials.shop_id) {
                    contactCredentials.msToken = freshToken;
                    contactCredentials.captured_at = new Date().toISOString();
                    console.log('📞 Updated CONTACT credentials with fresh msToken');
                  }
                  
                  console.log('✅ Updated all credential stores with fresh msToken');
                }
              }
            }
          }
        }
      } catch (error) {
        console.error('Error in response header listener:', error);
      }
    },
    { urls: ['*://mssdk-sg.byteoversea.com/web/report*'] },
    ['responseHeaders', 'extraHeaders']
  );
  
  console.log('✅ Web Request Listeners registered');
  
  // Start credential capture
  startCredentialCapture();
  
  // Connect to Socket.IO for real-time task execution
  console.log('🚀 Connecting to Socket.IO server...');
  connectToSocketIO();
  
  // Start task polling as backup/alternative to Socket.IO
  console.log('🔄 Starting task polling system...');
  startTaskPolling();
} else {
  console.warn('⚠️ Web Request API not available');
  
  // Still connect to Socket.IO
  console.log('🚀 Connecting to Socket.IO server (limited mode)...');
  connectToSocketIO();
  
  // Start task polling
  console.log('🔄 Starting task polling system...');
  startTaskPolling();
}
