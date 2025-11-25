// Popup Controller - Match dengan HTML yang ada

document.addEventListener('DOMContentLoaded', () => {
  const statusDiv = document.getElementById('statusDiv');
  const startBtn = document.getElementById('startBtn');
  const exportBtn = document.getElementById('exportBtn');
  const openKalodataBtn = document.getElementById('openKalodataBtn');
  const progress = document.getElementById('progress');
  const progressFill = document.getElementById('progressFill');
  const progressText = document.getElementById('progressText');
  const resultsDiv = document.getElementById('results');
  const shopIdInput = document.getElementById('shopId');
  const pageSizeInput = document.getElementById('pageSize');
  const maxPagesInput = document.getElementById('maxPages');
  const regionSelect = document.getElementById('region');
  
  let scrapedData = [];
  
  // Load stored shopId
  chrome.storage.sync.get(['shopId'], (data) => {
    if (data.shopId) {
      shopIdInput.value = data.shopId;
      shopIdInput.placeholder = 'Auto-detected: ' + data.shopId;
    }
  });
  
  // Show status message
  function showStatus(message, type = 'info') {
    statusDiv.textContent = message;
    statusDiv.className = `status ${type}`;
    statusDiv.classList.remove('hidden');
  }
  
  // Check session on load
  async function checkSession() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'checkSession' });
      
      if (!response) {
        showStatus('⚠️ Background worker not ready. Please reload extension.', 'warning');
        return;
      }
      
      if (response.success && response.hasSession) {
        showStatus('✅ Session Active - Ready to scrape', 'success');
      } else {
        showStatus('⚠️ Not logged in - Click "Open Kalodata" to login first', 'warning');
      }
    } catch (error) {
      console.error('Check session error:', error);
      showStatus('⚠️ Background worker crashed. Reload extension at chrome://extensions', 'error');
    }
  }
  
  // Open Kalodata
  openKalodataBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'openKalodata' });
    showStatus('Opening Kalodata... Please login and come back', 'warning');
  });
  
  // Start scraping
  startBtn.addEventListener('click', async () => {
    const shopId = shopIdInput.value.trim();
    const pageSize = parseInt(pageSizeInput.value) || 20;
    const maxPages = parseInt(maxPagesInput.value) || 5;
    const region = regionSelect.value;
    
    // Save shopId if user entered manually
    if (shopId) {
      chrome.storage.sync.set({ shopId: shopId });
    }
    
    startBtn.disabled = true;
    progress.classList.remove('hidden');
    resultsDiv.classList.add('hidden');
    exportBtn.classList.add('hidden');
    scrapedData = [];
    
    showStatus('🔄 Scraping creators...', 'warning');
    progressFill.style.width = '0%';
    progressText.textContent = 'Starting...';
    
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'scrapeCreators',
        params: {
          page: 1,
          pageSize: pageSize,
          maxPages: maxPages === 0 ? 999 : maxPages,
          region: region,
          shopId: shopId, // Send shopId from input
          sort: 'gmv',
          sortType: 'desc'
        }
      });
      
      if (!response) {
        throw new Error('Background worker not responding. Please reload extension.');
      }
      
      if (response.success) {
        scrapedData = response.data.creators;
        const total = response.data.total;
        const pages = response.data.pages;
        
        showStatus(`✅ Success! Found ${scrapedData.length} creators from ${pages} pages`, 'success');
        progressFill.style.width = '100%';
        progressText.textContent = `Complete: ${scrapedData.length}/${total} creators`;
        
        // Show results
        displayResults(scrapedData);
        exportBtn.classList.remove('hidden');
        
      } else {
        showStatus(`❌ Error: ${response.error}`, 'error');
        progressFill.style.width = '0%';
      }
      
    } catch (error) {
      showStatus(`❌ Error: ${error.message}`, 'error');
      progressFill.style.width = '0%';
    } finally {
      startBtn.disabled = false;
      setTimeout(() => {
        progress.classList.add('hidden');
      }, 2000);
    }
  });
  
  // Display results
  function displayResults(creators) {
    if (creators.length === 0) {
      resultsDiv.innerHTML = '<div class="result-item">No creators found</div>';
      resultsDiv.classList.remove('hidden');
      return;
    }
    
    let html = '<h3 style="margin-bottom: 12px; font-size: 14px;">Creator Contacts:</h3>';
    
    creators.slice(0, 10).forEach((creator, idx) => {
      html += `
        <div class="result-item">
          <strong>${idx + 1}. ${creator.nickName || 'N/A'}</strong><br>
          📧 ${creator.email || 'N/A'}<br>
          📱 ${creator.whatsapp || 'N/A'}<br>
          💰 GMV: $${(creator.gmv || 0).toLocaleString()}
        </div>
      `;
    });
    
    if (creators.length > 10) {
      html += `<div class="result-item" style="text-align: center; border-left: none;">
        ... and ${creators.length - 10} more creators
      </div>`;
    }
    
    resultsDiv.innerHTML = html;
    resultsDiv.classList.remove('hidden');
  }
  
  // Export to JSON
  exportBtn.addEventListener('click', () => {
    if (scrapedData.length === 0) {
      showStatus('❌ No data to export', 'error');
      return;
    }
    
    const dataStr = JSON.stringify(scrapedData, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kalodata-creators-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    
    showStatus('✅ Exported successfully!', 'success');
  });
  
  // Initial session check
  checkSession();
});
