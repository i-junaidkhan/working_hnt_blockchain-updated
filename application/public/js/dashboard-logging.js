/* ====================================================================
   Enhanced Blockchain Dashboard - Logging & Export System
   Live log capture, export functionality, and log management
   ==================================================================== */

// Logging Configuration
const LOGGING_CONFIG = {
    MAX_LIVE_LOGS: 1000,
    AUTO_EXPORT_INTERVAL: 300000, // 5 minutes
    LOG_LEVELS: {
        ERROR: { priority: 0, color: '#f87171', icon: '❌' },
        WARNING: { priority: 1, color: '#fbbf24', icon: '⚠️' },
        INFO: { priority: 2, color: '#60a5fa', icon: 'ℹ️' },
        SUCCESS: { priority: 3, color: '#34d399', icon: '✅' },
        API: { priority: 4, color: '#a78bfa', icon: '🔄' },
        BLOCKCHAIN: { priority: 5, color: '#fb923c', icon: '🔗' },
        SYSTEM: { priority: 6, color: '#6b7280', icon: '⚙️' }
    },
    EXPORT_FORMATS: {
        TXT: 'text/plain',
        JSON: 'application/json',
        CSV: 'text/csv'
    }
};

// Global Logging State
let loggingState = {
    liveLogs: [],
    isLoggingPaused: false,
    logFilters: {
        level: 'all',
        timeRange: 'all',
        searchTerm: ''
    },
    exportQueue: [],
    lastExportTime: null,
    logStats: {
        total: 0,
        byLevel: {},
        byHour: {}
    }
};

// Log Entry Class
class LogEntry {
    constructor(message, level = 'info', metadata = {}) {
        this.id = generateLogId();
        this.timestamp = new Date().toISOString();
        this.level = level.toUpperCase();
        this.message = message;
        this.metadata = metadata;
        this.sessionId = getSessionId();
        this.source = 'dashboard';
        this.exported = false;
    }

    format(formatType = 'display') {
        const config = LOGGING_CONFIG.LOG_LEVELS[this.level];
        const formattedTime = new Date(this.timestamp).toLocaleString();

        switch (formatType) {
            case 'display':
                return {
                    html: `<div class="log-entry log-${this.level.toLowerCase()}" data-log-id="${this.id}">
                        <span class="log-timestamp">[${formattedTime}]</span>
                        <span class="log-level" style="color: ${config?.color || '#666'}">${config?.icon || '•'} ${this.level}</span>
                        <span class="log-message">${escapeHtml(this.message)}</span>
                        ${Object.keys(this.metadata).length > 0 ? `<span class="log-metadata">${JSON.stringify(this.metadata)}</span>` : ''}
                    </div>`,
                    text: `[${formattedTime}] [${this.level}] ${this.message}${Object.keys(this.metadata).length > 0 ? ' | ' + JSON.stringify(this.metadata) : ''}`
                };
            case 'export':
                return `[${this.timestamp}] [${this.level}] ${this.message}${Object.keys(this.metadata).length > 0 ? ' | ' + JSON.stringify(this.metadata) : ''}`;
            case 'json':
                return {
                    id: this.id,
                    timestamp: this.timestamp,
                    level: this.level,
                    message: this.message,
                    metadata: this.metadata,
                    sessionId: this.sessionId,
                    source: this.source
                };
            default:
                return this.message;
        }
    }
}

// Enhanced Logging System
class LoggingSystem {
    constructor() {
        this.initializeLogging();
        this.setupEventListeners();
        this.startLogProcessor();
        this.initializeUI();
        
        logActivity('Enhanced Logging System initialized', 'system');
    }

    initializeLogging() {
        // Override console methods to capture logs
        this.originalConsole = {
            log: console.log.bind(console),
            warn: console.warn.bind(console),
            error: console.error.bind(console),
            info: console.info.bind(console)
        };

        // Enhanced console override
        console.log = (...args) => {
            this.originalConsole.log(...args);
            this.captureLog(args.join(' '), 'info');
        };

        console.warn = (...args) => {
            this.originalConsole.warn(...args);
            this.captureLog(args.join(' '), 'warning');
        };

        console.error = (...args) => {
            this.originalConsole.error(...args);
            this.captureLog(args.join(' '), 'error');
        };

        console.info = (...args) => {
            this.originalConsole.info(...args);
            this.captureLog(args.join(' '), 'info');
        };

        // Initialize log statistics
        Object.keys(LOGGING_CONFIG.LOG_LEVELS).forEach(level => {
            loggingState.logStats.byLevel[level] = 0;
        });
    }

    captureLog(message, level = 'info', metadata = {}) {
        if (loggingState.isLoggingPaused) return;

        const logEntry = new LogEntry(message, level, {
            ...metadata,
            url: window.location.href,
            userAgent: navigator.userAgent.substring(0, 100)
        });

        // Add to live logs
        loggingState.liveLogs.unshift(logEntry);

        // Maintain max log limit
        if (loggingState.liveLogs.length > LOGGING_CONFIG.MAX_LIVE_LOGS) {
            loggingState.liveLogs = loggingState.liveLogs.slice(0, LOGGING_CONFIG.MAX_LIVE_LOGS);
        }

        // Update statistics
        loggingState.logStats.total++;
        loggingState.logStats.byLevel[level.toUpperCase()]++;

        const currentHour = new Date().getHours();
        loggingState.logStats.byHour[currentHour] = (loggingState.logStats.byHour[currentHour] || 0) + 1;

        // Update UI
        this.updateLiveLogsDisplay();
        this.updateLogStats();

        return logEntry;
    }

    setupEventListeners() {
        // Clear logs button
        const clearLogsBtn = document.getElementById('clearLogsBtn');
        if (clearLogsBtn) {
            clearLogsBtn.addEventListener('click', () => this.clearLiveLogs());
        }

        // Pause logs button
        const pauseLogsBtn = document.getElementById('pauseLogsBtn');
        if (pauseLogsBtn) {
            pauseLogsBtn.addEventListener('click', () => this.toggleLogging());
        }

        // Export live logs button
        const exportLiveBtn = document.getElementById('exportLiveBtn');
        if (exportLiveBtn) {
            exportLiveBtn.addEventListener('click', () => this.exportLiveLogs());
        }

        // Download server logs button
        const downloadLogsBtn = document.getElementById('downloadLogsBtn');
        if (downloadLogsBtn) {
            downloadLogsBtn.addEventListener('click', () => this.downloadServerLogs());
        }

        // Show logs list button
        const showLogsListBtn = document.getElementById('showLogsListBtn');
        if (showLogsListBtn) {
            showLogsListBtn.addEventListener('click', () => this.showAvailableLogsList());
        }

        // Log level filter
        const logLevelFilter = document.getElementById('logLevelFilter');
        if (logLevelFilter) {
            logLevelFilter.addEventListener('change', (e) => {
                loggingState.logFilters.level = e.target.value;
                this.updateLiveLogsDisplay();
            });
        }

        // Log search
        const logSearchInput = document.getElementById('logSearchInput');
        if (logSearchInput) {
            logSearchInput.addEventListener('input', (e) => {
                loggingState.logFilters.searchTerm = e.target.value;
                this.updateLiveLogsDisplay();
            });
        }
    }

    initializeUI() {
        // Set default log date to today
        const logDateSelect = document.getElementById('logDateSelect');
        if (logDateSelect) {
            logDateSelect.value = new Date().toISOString().split('T')[0];
        }

        // Add log level filter if it doesn't exist
        this.createLogFilters();
        this.createLogSearch();

        // Initialize live logs display
        this.updateLiveLogsDisplay();
    }

    createLogFilters() {
        const liveLogsContainer = document.querySelector('.live-logs-container');
        if (!liveLogsContainer || document.getElementById('logFilters')) return;

        const filtersHtml = `
            <div id="logFilters" class="log-filters" style="padding: 0.75rem; background: #f8fafc; border-bottom: 1px solid #e2e8f0;">
                <div style="display: flex; gap: 1rem; align-items: center; flex-wrap: wrap;">
                    <div>
                        <label for="logLevelFilter" style="margin-right: 0.5rem; font-size: 0.875rem; font-weight: 500;">Level:</label>
                        <select id="logLevelFilter" style="padding: 0.25rem 0.5rem; border: 1px solid #d1d5db; border-radius: 4px; font-size: 0.875rem;">
                            <option value="all">All Levels</option>
                            ${Object.keys(LOGGING_CONFIG.LOG_LEVELS).map(level => 
                                `<option value="${level.toLowerCase()}">${LOGGING_CONFIG.LOG_LEVELS[level].icon} ${level}</option>`
                            ).join('')}
                        </select>
                    </div>
                    
                    <div>
                        <label for="logSearchInput" style="margin-right: 0.5rem; font-size: 0.875rem; font-weight: 500;">Search:</label>
                        <input type="text" id="logSearchInput" placeholder="Search logs..." 
                               style="padding: 0.25rem 0.5rem; border: 1px solid #d1d5db; border-radius: 4px; font-size: 0.875rem; width: 200px;">
                    </div>
                    
                    <div style="margin-left: auto;">
                        <span id="logCount" style="font-size: 0.875rem; color: #6b7280;"></span>
                    </div>
                </div>
            </div>
        `;

        liveLogsContainer.insertAdjacentHTML('afterbegin', filtersHtml);
    }

    createLogSearch() {
        // Additional search functionality is handled in the filters creation
    }

    updateLiveLogsDisplay() {
        const liveLogsElement = document.getElementById('liveLogs');
        if (!liveLogsElement) return;

        // Apply filters
        let filteredLogs = loggingState.liveLogs;

        // Level filter
        if (loggingState.logFilters.level !== 'all') {
            filteredLogs = filteredLogs.filter(log => 
                log.level.toLowerCase() === loggingState.logFilters.level
            );
        }

        // Search filter
        if (loggingState.logFilters.searchTerm) {
            const searchTerm = loggingState.logFilters.searchTerm.toLowerCase();
            filteredLogs = filteredLogs.filter(log => 
                log.message.toLowerCase().includes(searchTerm) ||
                log.level.toLowerCase().includes(searchTerm)
            );
        }

        // Generate HTML
        const logsHtml = filteredLogs.map(log => log.format('display').html).join('');
        
        liveLogsElement.innerHTML = logsHtml || '<div class="log-entry" style="color: #6b7280; font-style: italic;">No logs to display</div>';

        // Update log count
        const logCountElement = document.getElementById('logCount');
        if (logCountElement) {
            logCountElement.textContent = `${filteredLogs.length} / ${loggingState.liveLogs.length} logs`;
        }

        // Auto-scroll to bottom
        liveLogsElement.scrollTop = liveLogsElement.scrollHeight;
    }

    updateLogStats() {
        const statsContainer = document.getElementById('logStats');
        if (!statsContainer) return;

        const stats = loggingState.logStats;
        const recentLogs = loggingState.liveLogs.slice(0, 100); // Last 100 logs

        const levelCounts = Object.keys(LOGGING_CONFIG.LOG_LEVELS).map(level => {
            const count = recentLogs.filter(log => log.level === level).length;
            const config = LOGGING_CONFIG.LOG_LEVELS[level];
            return `<span style="color: ${config.color};">${config.icon} ${level}: ${count}</span>`;
        }).join(' | ');

        statsContainer.innerHTML = `
            <div class="log-stats" style="font-size: 0.75rem; color: #6b7280; margin-top: 0.5rem; padding: 0.5rem; background: #f9fafb; border-radius: 4px;">
                Total: ${stats.total} | Recent: ${levelCounts}
            </div>
        `;
    }

    clearLiveLogs() {
        loggingState.liveLogs = [];
        this.updateLiveLogsDisplay();
        this.captureLog('Live logs cleared by user', 'info');
    }

    toggleLogging() {
        loggingState.isLoggingPaused = !loggingState.isLoggingPaused;
        const pauseBtn = document.getElementById('pauseLogsBtn');
        
        if (pauseBtn) {
            if (loggingState.isLoggingPaused) {
                pauseBtn.textContent = '▶️ Resume';
                pauseBtn.classList.add('paused');
                this.captureLog('Live logging paused', 'warning');
            } else {
                pauseBtn.textContent = '⏸️ Pause';
                pauseBtn.classList.remove('paused');
                this.captureLog('Live logging resumed', 'success');
            }
        }
    }

    // Export live logs to file
    async exportLiveLogs(format = 'txt') {
        try {
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const filename = `blockchain-live-logs-${timestamp}.${format}`;

            let content = '';
            let mimeType = LOGGING_CONFIG.EXPORT_FORMATS.TXT;

            switch (format.toLowerCase()) {
                case 'txt':
                    content = this.formatLogsAsText();
                    mimeType = LOGGING_CONFIG.EXPORT_FORMATS.TXT;
                    break;
                case 'json':
                    content = this.formatLogsAsJson();
                    mimeType = LOGGING_CONFIG.EXPORT_FORMATS.JSON;
                    break;
                case 'csv':
                    content = this.formatLogsAsCsv();
                    mimeType = LOGGING_CONFIG.EXPORT_FORMATS.CSV;
                    break;
                default:
                    throw new Error(`Unsupported export format: ${format}`);
            }

            // Create and trigger download
            const blob = new Blob([content], { type: mimeType });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            // Mark logs as exported
            loggingState.liveLogs.forEach(log => log.exported = true);
            loggingState.lastExportTime = new Date().toISOString();

            this.captureLog(`Live logs exported: ${filename} (${loggingState.liveLogs.length} entries)`, 'success');
            showNotification(`Live logs exported: ${filename}`, 'success');

            return { filename, entryCount: loggingState.liveLogs.length };

        } catch (error) {
            this.captureLog(`Log export failed: ${error.message}`, 'error');
            showNotification(`Export failed: ${error.message}`, 'error');
            throw error;
        }
    }

    formatLogsAsText() {
        const header = `# Enhanced Blockchain Dashboard - Live Logs Export
# Export Time: ${new Date().toISOString()}
# Total Entries: ${loggingState.liveLogs.length}
# Session: ${getSessionId()}
# ===============================================

`;

        const logs = loggingState.liveLogs
            .map(log => log.format('export'))
            .join('\n');

        return header + logs;
    }

    formatLogsAsJson() {
        const exportData = {
            metadata: {
                exportTime: new Date().toISOString(),
                totalEntries: loggingState.liveLogs.length,
                sessionId: getSessionId(),
                source: 'Enhanced Blockchain Dashboard',
                version: '2.0',
                statistics: loggingState.logStats
            },
            logs: loggingState.liveLogs.map(log => log.format('json'))
        };

        return JSON.stringify(exportData, null, 2);
    }

    formatLogsAsCsv() {
        const headers = ['Timestamp', 'Level', 'Message', 'Metadata', 'SessionId'];
        const csvLines = [headers.join(',')];

        loggingState.liveLogs.forEach(log => {
            const row = [
                `"${log.timestamp}"`,
                `"${log.level}"`,
                `"${log.message.replace(/"/g, '""')}"`,
                `"${JSON.stringify(log.metadata).replace(/"/g, '""')}"`,
                `"${log.sessionId}"`
            ];
            csvLines.push(row.join(','));
        });

        return csvLines.join('\n');
    }

    // Download server logs
    async downloadServerLogs() {
        const logTypeSelect = document.getElementById('logTypeSelect');
        const logDateSelect = document.getElementById('logDateSelect');
        
        if (!logTypeSelect || !logDateSelect) {
            showNotification('Log controls not found', 'error');
            return;
        }

        const logType = logTypeSelect.value;
        const date = logDateSelect.value;

        try {
            this.captureLog(`Requesting server logs: ${logType} for ${date}`, 'info');
            showNotification('Downloading server logs...', 'info');

            const blob = await BlockchainDashboard.api.downloadLogs(logType, date);
            
            const filename = `blockchain-server-${logType}-${date}.txt`;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            this.captureLog(`Server logs downloaded: ${filename}`, 'success');
            showNotification(`Server logs downloaded: ${filename}`, 'success');

        } catch (error) {
            this.captureLog(`Server log download failed: ${error.message}`, 'error');
            BlockchainDashboard.utils.handleApiError(error, 'Server Log Download');
        }
    }

    // Show available server logs
    async showAvailableLogsList() {
        const logFilesList = document.getElementById('logFilesList');
        const logFilesContent = document.getElementById('logFilesContent');

        if (!logFilesList || !logFilesContent) return;

        try {
            this.captureLog('Fetching available server log files', 'info');

            const response = await BlockchainDashboard.api.getAvailableLogs();
            
            if (!response.success) {
                throw new Error('Failed to fetch log files');
            }

            const filesHtml = response.logs.map(log => `
                <div class="log-file-item fade-in">
                    <div class="log-file-info">
                        <div class="log-file-name">📄 ${log.filename}</div>
                        <div class="log-file-meta">
                            <span><strong>Type:</strong> ${log.type}</span>
                            <span><strong>Date:</strong> ${log.date}</span>
                            <span><strong>Size:</strong> ${log.sizeFormatted}</span>
                            <span><strong>Modified:</strong> ${new Date(log.modified).toLocaleString()}</span>
                        </div>
                    </div>
                    <div class="log-file-actions">
                        <button class="download-btn" onclick="downloadServerLogFile('${log.type}', '${log.date}')">
                            💾 Download
                        </button>
                    </div>
                </div>
            `).join('');

            logFilesContent.innerHTML = filesHtml || '<p class="empty-state-description">No server log files available</p>';
            logFilesList.style.display = 'block';

            this.captureLog(`Found ${response.logs.length} server log files`, 'success');

        } catch (error) {
            logFilesContent.innerHTML = '<p class="empty-state-description">Failed to load server log files</p>';
            this.captureLog(`Failed to fetch server log files: ${error.message}`, 'error');
            showNotification('Failed to load server log files', 'error');
        }
    }

    startLogProcessor() {
        // Auto-export logs periodically if enabled
        setInterval(() => {
            if (loggingState.liveLogs.length > 500) {
                this.autoExportLogs();
            }
        }, LOGGING_CONFIG.AUTO_EXPORT_INTERVAL);

        // Update statistics periodically
        setInterval(() => {
            this.updateLogStats();
        }, 30000);
    }

    async autoExportLogs() {
        if (!loggingState.lastExportTime || 
            Date.now() - new Date(loggingState.lastExportTime).getTime() > LOGGING_CONFIG.AUTO_EXPORT_INTERVAL) {
            
            try {
                await this.exportLiveLogs('txt');
                this.captureLog('Auto-exported live logs', 'info');
            } catch (error) {
                this.captureLog(`Auto-export failed: ${error.message}`, 'error');
            }
        }
    }

    // Get logging statistics
    getStatistics() {
        return {
            ...loggingState.logStats,
            currentLogs: loggingState.liveLogs.length,
            isLoggingPaused: loggingState.isLoggingPaused,
            lastExportTime: loggingState.lastExportTime,
            sessionId: getSessionId()
        };
    }
}

// Utility Functions
function generateLogId() {
    return 'log_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 5);
}

function getSessionId() {
    let sessionId = sessionStorage.getItem('blockchain_session_id');
    if (!sessionId) {
        sessionId = 'session_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 8);
        sessionStorage.setItem('blockchain_session_id', sessionId);
    }
    return sessionId;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Global function for downloading server log files
window.downloadServerLogFile = async function(logType, date) {
    try {
        showNotification(`Downloading ${logType} logs for ${date}...`, 'info');

        const blob = await BlockchainDashboard.api.downloadLogs(logType, date);
        
        const filename = `blockchain-server-${logType}-${date}.txt`;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        loggingSystem.captureLog(`Downloaded server log file: ${filename}`, 'success');
        showNotification(`Downloaded: ${filename}`, 'success');

    } catch (error) {
        loggingSystem.captureLog(`Server log download failed: ${error.message}`, 'error');
        showNotification(`Download failed: ${error.message}`, 'error');
    }
};

// Enhanced logActivity function (replaces the basic one)
window.logActivity = function(message, level = 'info', metadata = {}) {
    if (window.loggingSystem) {
        return window.loggingSystem.captureLog(message, level, metadata);
    } else {
        // Fallback for early initialization
        console.log(`[${level.toUpperCase()}] ${message}`);
        return null;
    }
};

// Initialize Logging System
let loggingSystem;

function initializeLoggingSystem() {
    loggingSystem = new LoggingSystem();
    
    // Make it globally available
    window.loggingSystem = loggingSystem;
    window.LoggingSystem = {
        instance: loggingSystem,
        exportLiveLogs: (format) => loggingSystem.exportLiveLogs(format),
        downloadServerLogs: () => loggingSystem.downloadServerLogs(),
        showAvailableLogs: () => loggingSystem.showAvailableLogsList(),
        clearLogs: () => loggingSystem.clearLiveLogs(),
        toggleLogging: () => loggingSystem.toggleLogging(),
        getStats: () => loggingSystem.getStatistics()
    };

    // Add log stats container if it doesn't exist
    const liveLogsContainer = document.getElementById('liveLogs');
    if (liveLogsContainer && !document.getElementById('logStats')) {
        liveLogsContainer.parentNode.insertAdjacentHTML('afterend', '<div id="logStats"></div>');
    }

    logActivity('Enhanced Logging System with export functionality initialized', 'success');
    console.log('✅ Dashboard Logging System initialized with full export capabilities');
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        setTimeout(initializeLoggingSystem, 1500); // Allow other systems to initialize
    });
} else {
    setTimeout(initializeLoggingSystem, 1500);
}

// Export additional functionality
window.exportLogsInFormat = async function(format) {
    if (window.loggingSystem) {
        return await window.loggingSystem.exportLiveLogs(format);
    }
    throw new Error('Logging system not initialized');
};

console.log('✅ Enhanced Logging & Export System loaded');
