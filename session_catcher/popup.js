document.addEventListener('DOMContentLoaded', function() {
  console.log('🚀 Popup loaded');
  
  const statusEl = document.getElementById('status');
  const credentialsEl = document.getElementById('credentials');
  const lastUpdateEl = document.getElementById('last-update');
  const taskStatusEl = document.getElementById('task-status');
  const taskListEl = document.getElementById('task-list');
  const connectionDotEl = document.getElementById('connection-dot');
  const connectionTextEl = document.getElementById('connection-text');
  const activeCountEl = document.getElementById('active-count');
  const queuedCountEl = document.getElementById('queued-count');
  const completedCountEl = document.getElementById('completed-count');
  const failedCountEl = document.getElementById('failed-count');
  
  // Polling status elements (now in HTML)
  const pollingDotEl = document.getElementById('polling-dot');
  const pollingTextEl = document.getElementById('polling-text');
  const pollingLogsEl = document.getElementById('polling-logs');
  const pollCounterEl = document.getElementById('poll-counter');
  
  let pollingLogs = [];
  let pollCount = 0;
  const MAX_POLL_LOGS = 20;
  
  console.log('Elements found:', {
    status: !!statusEl,
    credentials: !!credentialsEl,
    lastUpdate: !!lastUpdateEl,
    taskStatus: !!taskStatusEl,
    taskList: !!taskListEl,
    connection: !!connectionDotEl
  });

  let taskHistory = [];
  let taskMetrics = {
    active: 0,
    queued: 0,
    completed: 0,
    failed: 0
  };
  const MAX_TASKS = 10;

  function updateDisplay() {
    chrome.runtime.sendMessage({ action: 'getCredentials' }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('Runtime error:', chrome.runtime.lastError);
        statusEl.textContent = '❌ Error: ' + chrome.runtime.lastError.message;
        statusEl.className = 'status';
        return;
      }

      console.log('Credentials response:', response);
      const creds = response?.credentials;
      
      if (creds && creds.shop_id) {
        console.log('✅ Credentials found:', creds.shop_id);
        statusEl.textContent = '✅ Credentials Detected!';
        statusEl.className = 'status detected';
        
        credentialsEl.innerHTML = `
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
            <div class="cred-value">${creds.msToken ? creds.msToken.substring(0, 30) + '...' : '-'}</div>
          </div>
          <div class="cred-item">
            <div class="cred-label">X-Bogus</div>
            <div class="cred-value">${creds.x_bogus ? creds.x_bogus.substring(0, 30) + '...' : '-'}</div>
          </div>
          <div class="cred-item">
            <div class="cred-label">X-Gnarly</div>
            <div class="cred-value">${creds.x_gnarly ? creds.x_gnarly.substring(0, 30) + '...' : '-'}</div>
          </div>
          <div class="cred-item">
            <div class="cred-label">FP</div>
            <div class="cred-value">${creds.fp || '-'}</div>
          </div>
          <div class="cred-item">
            <div class="cred-label">Cookies</div>
            <div class="cred-value">${creds.cookies ? creds.cookies.length + ' chars' : '-'}</div>
          </div>
          <div class="cred-item">
            <div class="cred-label">Page URL</div>
            <div class="cred-value">${creds.page_url}</div>
          </div>
        `;
        
        lastUpdateEl.textContent = new Date(creds.captured_at).toLocaleTimeString();
      } else {
        console.log('⏳ No credentials yet');
        statusEl.textContent = '⏳ Waiting for TikTok Affiliate API call...';
        statusEl.className = 'status';
        credentialsEl.innerHTML = '<div class="cred-item"><div class="cred-value">No credentials detected yet. Navigate or refresh TikTok Affiliate page.</div></div>';
        lastUpdateEl.textContent = '-';
      }
    });
  }

  function updateTaskDisplay() {
    chrome.runtime.sendMessage({ action: 'getTaskStatus' }, (response) => {
      if (chrome.runtime.lastError) {
        connectionDotEl.classList.remove('connected');
        connectionTextEl.textContent = 'Connection Error';
        pollingDotEl.classList.remove('connected');
        pollingTextEl.textContent = 'Polling: Error';
        return;
      }
      
      console.log('Task status:', response);
      
      // Update Socket.IO connection status
      if (response.isConnected) {
        connectionDotEl.classList.add('connected');
        connectionTextEl.textContent = 'Socket.IO: Connected';
      } else {
        connectionDotEl.classList.remove('connected');
        connectionTextEl.textContent = 'Socket.IO: Disconnected';
      }
      
      // Update Polling status
      if (response.polling) {
        if (response.polling.enabled && response.polling.active) {
          pollingDotEl.classList.add('connected');
          pollingTextEl.textContent = `Polling: Active (${response.polling.interval}ms)`;
        } else if (response.polling.enabled) {
          pollingDotEl.classList.add('connected');
          pollingTextEl.textContent = 'Polling: Enabled';
        } else {
          pollingDotEl.classList.remove('connected');
          pollingTextEl.textContent = 'Polling: Disabled';
        }
      } else {
        pollingDotEl.classList.remove('connected');
        pollingTextEl.textContent = 'Polling: Unknown';
      }
      
      // Update task status badge
      if (response.isExecuting) {
        taskStatusEl.textContent = 'Executing';
        taskStatusEl.className = 'task-status executing';
      } else if (response.metrics && response.metrics.active > 0) {
        taskStatusEl.textContent = 'Processing';
        taskStatusEl.className = 'task-status executing';
      } else {
        taskStatusEl.textContent = 'Idle';
        taskStatusEl.className = 'task-status idle';
      }
      
      // Update metrics
      if (response.metrics) {
        activeCountEl.textContent = response.metrics.active || 0;
        queuedCountEl.textContent = (response.metrics.queued || 0) + (response.metrics.searchQueued || 0);
        completedCountEl.textContent = response.metrics.completed || 0;
        failedCountEl.textContent = response.metrics.failed || 0;
        
        taskMetrics = response.metrics;
      }
      
      // Update task list
      if (response.allTasks && response.allTasks.length > 0) {
        // Add new tasks to history
        response.allTasks.forEach(task => {
          const exists = taskHistory.find(t => t.id === task.id);
          if (!exists) {
            taskHistory.unshift(task);
          }
        });
        
        // Limit history
        if (taskHistory.length > MAX_TASKS) {
          taskHistory = taskHistory.slice(0, MAX_TASKS);
        }
        
        renderTaskList();
      }
    });
  }
  
  function renderTaskList() {
    if (taskHistory.length === 0) {
      taskListEl.innerHTML = '<div class="empty-state">No tasks yet. Waiting for task execution...</div>';
      return;
    }
    
    taskListEl.innerHTML = taskHistory.map(task => {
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
          ${task.result ? `<div style="color: #10b981; font-size: 10px; margin-top: 4px;">✅ Completed successfully</div>` : ''}
        </div>
      `;
    }).join('');
  }

  // Function to update polling logs
  function updatePollingLogs() {
    chrome.runtime.sendMessage({ action: 'getPollingLogs' }, (response) => {
      if (chrome.runtime.lastError || !response?.success) {
        return;
      }
      
      pollingLogs = response.logs || [];
      pollCount = response.totalPolls || 0;
      
      // Update poll counter
      pollCounterEl.textContent = `${pollCount} polls`;
      pollCounterEl.className = 'task-status ' + (pollCount > 0 ? 'executing' : 'idle');
      
      if (pollingLogs.length === 0) {
        pollingLogsEl.innerHTML = '<div class="empty-state">Waiting for first poll...</div>';
        return;
      }
      
      // Render polling logs
      pollingLogsEl.innerHTML = pollingLogs.slice(0, MAX_POLL_LOGS).map(log => {
        const time = new Date(log.timestamp).toLocaleTimeString();
        const itemClass = log.hasTask ? 'has-task' : (log.error ? 'error' : '');
        const statusIcon = log.hasTask ? '✅' : (log.error ? '❌' : '⏸️');
        const resultClass = log.hasTask ? 'success' : (log.error ? 'error' : '');
        
        let resultText = '';
        if (log.hasTask) {
          resultText = `Task Found: #${log.taskId}`;
        } else if (log.error) {
          resultText = `Error: ${log.error}`;
        } else {
          resultText = 'No pending tasks';
        }
        
        return `
          <div class="polling-item ${itemClass}">
            <div class="polling-info">
              <span class="polling-number">${statusIcon} Poll #${log.pollNumber}</span>
              <span class="polling-result ${resultClass}">${resultText}</span>
            </div>
            <span class="polling-time">${time}</span>
          </div>
        `;
      }).join('');
    });
  }
  
  // Update immediately
  updateDisplay();
  updateTaskDisplay();
  updateUrlLogs();
  updateAntiBotParams();
  updatePollingLogs();
  
  // Update every 1 second
  setInterval(updateDisplay, 1000);
  setInterval(updateTaskDisplay, 1000);
  setInterval(updateUrlLogs, 2000);
  setInterval(updatePollingLogs, 1000);
  
  // Button event listeners
  document.getElementById('refresh-logs').addEventListener('click', updateUrlLogs);
  document.getElementById('clear-logs').addEventListener('click', clearLogs);
  document.getElementById('generate-params').addEventListener('click', generateAntiBotParams);
  
  function updateUrlLogs() {
    chrome.runtime.sendMessage({ action: 'getUrlLogs' }, (response) => {
      if (chrome.runtime.lastError || !response?.success) {
        return;
      }
      
      const urlLogsEl = document.getElementById('url-logs-list');
      const logs = response.logs || [];
      
      if (logs.length === 0) {
        urlLogsEl.innerHTML = '<div style="color: #999; font-size: 11px; text-align: center; padding: 20px;">No scripts detected yet</div>';
        return;
      }
      
      urlLogsEl.innerHTML = logs.slice(0, 10).map(log => {
        const time = new Date(log.timestamp).toLocaleTimeString();
        
        return `
          <div class="log-item">
            <div class="log-time">${time} - ${log.initiator || 'Unknown'}</div>
            <div class="log-url">${log.targetUrl.substring(0, 80)}...</div>
            <div class="log-params">
              ${log.scriptUrl ? `<div class="log-param"><strong>Script:</strong> ${log.scriptUrl}</div>` : ''}
              ${log.lineNumber ? `<div class="log-param"><strong>Line:</strong> ${log.lineNumber}</div>` : ''}
              ${log.functionName ? `<div class="log-param"><strong>Function:</strong> ${log.functionName}</div>` : ''}
              <button class="btn-small" onclick="viewStack('${log.id}')" style="margin-top: 6px;">📜 View Stack Trace</button>
              ${log.scriptUrl ? `<button class="btn-small" onclick="viewSource('${encodeURIComponent(log.scriptUrl)}')" style="margin-top: 6px;">📄 View Source</button>` : ''}
            </div>
          </div>
        `;
      }).join('');
    });
  }
  
  window.viewStack = function(logId) {
    chrome.runtime.sendMessage({ action: 'getUrlLogs' }, (response) => {
      const log = response.logs.find(l => l.id == logId);
      if (log && log.stackTrace) {
        alert('Stack Trace:\n\n' + log.stackTrace);
      }
    });
  };
  
  window.viewSource = function(scriptUrl) {
    const url = decodeURIComponent(scriptUrl);
    chrome.runtime.sendMessage({ 
      action: 'getScriptSource',
      scriptUrl: url
    }, (response) => {
      if (response?.success) {
        // Open dalam window baru
        const win = window.open('', '_blank');
        win.document.write(`
          <html>
          <head>
            <title>Script Source</title>
            <style>
              body { font-family: monospace; margin: 20px; }
              pre { background: #f5f5f5; padding: 15px; overflow-x: auto; }
              .header { background: #667eea; color: white; padding: 10px; margin: -20px -20px 20px -20px; }
            </style>
          </head>
          <body>
            <div class="header">
              <h2>Script Source: ${url}</h2>
            </div>
            <pre>${response.sourceCode.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
          </body>
          </html>
        `);
      } else {
        alert('Failed to fetch source: ' + (response?.error || 'Unknown error'));
      }
    });
  };
  
  function updateAntiBotParams() {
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
  }
  
  function clearLogs() {
    chrome.runtime.sendMessage({ action: 'clearLogs' }, (response) => {
      if (response?.success) {
        updateUrlLogs();
      }
    });
  }
  
  function generateAntiBotParams() {
    const statusEl = document.getElementById('param-status');
    statusEl.textContent = '⏳ Generating & Sending via Page...';
    
    chrome.runtime.sendMessage({ action: 'generateAntiBotParams' }, (response) => {
      if (response?.success) {
        statusEl.textContent = '✅ Sent via Page Context (Check Console)';
        statusEl.className = 'param-status cached';
        updateAntiBotParams();
      } else {
        statusEl.textContent = '❌ Error: ' + (response?.error || 'Unknown error');
        statusEl.className = 'param-status error';
      }
    });
  }
});
