// Page Context Helper - Runs in actual page context, not content script isolated world
// This file is injected as external script to bypass CSP

console.log('🌟 Page Context Helper loaded');

// Prevent multiple injections completely
if (window.__PAGE_CONTEXT_HELPER_LOADED__) {
  console.log('⚠️ Page context helper already loaded, exiting to prevent duplicate declarations');
  throw new Error('Page context helper already loaded'); // This will silently fail the injection
}
window.__PAGE_CONTEXT_HELPER_LOADED__ = true;

const COMMAND_FLAG = '__EXTENSION_HELPER_COMMAND__';

// Wait for DOM to be ready before setting up
function setupInterceptor() {
  // Skip if already set up
  if (window.__EXTENSION_XHR_INTERCEPTOR__?.isListening) {
    console.log('⚠️ XHR interceptor already active, skipping setup');
    return;
  }
  
  console.log('🎣 Setting up XHR interceptor in page context');
  
  // Expose helper function to window for XHR interception
  window.__EXTENSION_XHR_INTERCEPTOR__ = {
    capturedResponse: null,
    isListening: false,
    
    startListening() {
      if (this.isListening) return;
      this.isListening = true;
      
      console.log('🎣 Starting XHR interception in page context');
      
      // Store original XHR
      const originalOpen = XMLHttpRequest.prototype.open;
      const originalSend = XMLHttpRequest.prototype.send;
      
      XMLHttpRequest.prototype.open = function(method, url, ...args) {
        this._interceptor_method = method;
        this._interceptor_url = url;
        return originalOpen.apply(this, [method, url, ...args]);
      };
      
      XMLHttpRequest.prototype.send = function(...args) {
        const xhr = this;
        
        if (xhr._interceptor_url && xhr._interceptor_url.includes('/marketplace/find')) {
          console.log('🎯 Intercepted /marketplace/find in PAGE CONTEXT');
          
          const originalOnLoad = xhr.onload;
          const originalOnReadyStateChange = xhr.onreadystatechange;
          
          xhr.onload = function() {
            console.log('✅ XHR onload in PAGE CONTEXT', {
              status: xhr.status,
              readyState: xhr.readyState,
              responseLength: xhr.responseText?.length
            });
            try {
              const parsedResponse = JSON.parse(xhr.responseText);
              window.__EXTENSION_XHR_INTERCEPTOR__.capturedResponse = parsedResponse;
              
              console.log('🎉 Response parsed in PAGE CONTEXT:', {
                code: parsedResponse?.code,
                hasCreatorList: !!parsedResponse?.creator_profile_list,
                creatorCount: parsedResponse?.creator_profile_list?.length
              });
              
              // Dispatch custom event to content script
              const event = new CustomEvent('__EXTENSION_XHR_CAPTURED__', {
                detail: parsedResponse,
                bubbles: true,
                composed: true
              });
              
              console.log('📡 Dispatching event to window:', event.type);
              const dispatched = window.dispatchEvent(event);
              console.log('📡 Event dispatched:', dispatched ? '✅ Success' : '❌ Failed');
              
              // Also try document dispatch as fallback
              document.dispatchEvent(new CustomEvent('__EXTENSION_XHR_CAPTURED__', {
                detail: parsedResponse,
                bubbles: true,
                composed: true
              }));
              console.log('📡 Also dispatched to document');
              
            } catch (e) {
              console.error('❌ Failed to parse in PAGE CONTEXT:', e);
              console.error('Response text:', xhr.responseText?.substring(0, 200));
            }
            
            if (originalOnLoad) originalOnLoad.apply(this, arguments);
          };
          
          xhr.onreadystatechange = function() {
            if (xhr.readyState === 4 && xhr.status === 200 && !window.__EXTENSION_XHR_INTERCEPTOR__.capturedResponse) {
              try {
                window.__EXTENSION_XHR_INTERCEPTOR__.capturedResponse = JSON.parse(xhr.responseText);
                console.log('🎉 Response captured via readyStateChange in PAGE CONTEXT');
                
                window.dispatchEvent(new CustomEvent('__EXTENSION_XHR_CAPTURED__', {
                  detail: window.__EXTENSION_XHR_INTERCEPTOR__.capturedResponse
                }));
              } catch (e) {
                console.error('❌ Failed to parse in PAGE CONTEXT:', e);
              }
            }
            
            if (originalOnReadyStateChange) originalOnReadyStateChange.apply(this, arguments);
          };
        }
        
        return originalSend.apply(this, args);
      };
      
      console.log('✅ XHR interception active in PAGE CONTEXT');
    },
    
    stopListening() {
      this.isListening = false;
      this.capturedResponse = null;
      // Note: We don't restore prototypes to avoid conflicts
    }
  };

  // Setup when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      console.log('📄 DOM ready, starting XHR interceptor');
      window.__EXTENSION_XHR_INTERCEPTOR__.startListening();
    });
  } else {
    // DOM already loaded
    console.log('📄 DOM already loaded, starting XHR interceptor immediately');
    window.__EXTENSION_XHR_INTERCEPTOR__.startListening();
  }
}

function installByteoverseaHelper() {
  if (window.sendToByteoversea) {
    return;
  }
  
  window.sendToByteoversea = function(msToken, xBogus, xGnarly) {
    const url = new URL('https://mssdk-sg.byteoversea.com/web/report');
    if (msToken) url.searchParams.set('msToken', msToken);
    if (xBogus) url.searchParams.set('X-Bogus', xBogus);
    if (xGnarly) url.searchParams.set('X-Gnarly', xGnarly);
    
    console.group('🚀 sendToByteoversea()');
    console.log('URL:', url.toString());
    if (msToken) console.log('msToken:', `${msToken}`.substring(0, 40) + '...');
    if (xBogus) console.log('X-Bogus:', xBogus);
    if (xGnarly) console.log('X-Gnarly:', `${xGnarly}`.substring(0, 40) + '...');
    console.groupEnd();
    
    return fetch(url.toString(), {
      method: 'GET',
      credentials: 'include',
      headers: {
        'Accept': '*/*',
        'User-Agent': navigator.userAgent
      }
    })
    .then(response => {
      console.log('✅ Response Status:', response.status);
      return response.text().then(text => ({
        status: response.status,
        statusText: response.statusText,
        body: text
      }));
    })
    .then(result => {
      console.log('📦 Response:', result);
      return result;
    })
    .catch(error => {
      console.error('❌ Request Failed:', error);
      throw error;
    });
  };
  
  console.log('✅ window.sendToByteoversea() available');
}

function installStackTraceInterceptor() {
  if (window.__EXTENSION_STACKTRACE_INSTALLED__) {
    console.log('⚠️ Stack trace interceptor already installed');
    return;
  }
  
  window.__EXTENSION_STACKTRACE_INSTALLED__ = true;
  const originalFetch = window.fetch;
  const originalXHR = window.XMLHttpRequest.prototype.open;
  
  window.fetch = function(...args) {
    const url = args[0];
    if (url && (url.includes('byteoversea') || url.includes('mssdk'))) {
      const stack = new Error().stack;
      console.group('🎯 FETCH CALL DETECTED');
      console.log('URL:', url);
      console.log('Stack Trace:', stack);
      console.groupEnd();
      
      window.postMessage({
        type: 'BYTEOVERSEA_FETCH',
        url: url,
        stack: stack,
        timestamp: Date.now()
      }, '*');
    }
    return originalFetch.apply(this, args);
  };
  
  window.XMLHttpRequest.prototype.open = function(method, url, ...rest) {
    if (url && (url.includes('byteoversea') || url.includes('mssdk'))) {
      const stack = new Error().stack;
      console.group('🎯 XHR CALL DETECTED');
      console.log('Method:', method);
      console.log('URL:', url);
      console.log('Stack Trace:', stack);
      console.groupEnd();
      
      window.postMessage({
        type: 'BYTEOVERSEA_XHR',
        method: method,
        url: url,
        stack: stack,
        timestamp: Date.now()
      }, '*');
    }
    return originalXHR.apply(this, [method, url, ...rest]);
  };
  
  console.log('✅ ByteOversea interceptors installed');
}

function handleExtensionCommand(event) {
  if (event.source !== window || !event.data || event.data[COMMAND_FLAG] !== true) {
    return;
  }
  
  const { command, payload } = event.data;
  if (command === 'captureStackTrace') {
    installStackTraceInterceptor();
  } else if (command === 'sendByteoversea') {
    installByteoverseaHelper();
    if (typeof window.sendToByteoversea === 'function') {
      window.sendToByteoversea(payload?.msToken, payload?.xBogus, payload?.xGnarly)
        .then(result => {
          window.postMessage({
            type: 'BYTEOVERSEA_SEND_COMPLETE',
            status: 'success',
            result
          }, '*');
        })
        .catch(error => {
          window.postMessage({
            type: 'BYTEOVERSEA_SEND_COMPLETE',
            status: 'error',
            error: error?.message || String(error)
          }, '*');
        });
    }
  }
}

// Execute setup
setupInterceptor();
installByteoverseaHelper();
window.addEventListener('message', handleExtensionCommand);
