/* ====================================================================
   Enhanced Blockchain Dashboard - Messaging System
   Same-faction messaging, inter-node communication, and message management
   ==================================================================== */

// Messaging System Configuration
const MESSAGING_CONFIG = {
    SUPPORTED_FACTIONS: ['OriginOrgMSP', 'DestOrgMSP'],
    MESSAGE_TYPES: {
        DOCUMENT_TRANSFER: 'document_transfer',
        APPROVAL: 'approval', 
        REJECTION: 'rejection',
        NOTIFICATION: 'notification',
        STATUS_UPDATE: 'status_update'
    },
    ROUTING_RULES: {
        SAME_FACTION: 'internal',
        CROSS_FACTION: 'external',
        BROADCAST: 'broadcast'
    },
    MAX_MESSAGE_LENGTH: 500,
    MESSAGE_RETENTION_DAYS: 30
};

// Messaging State Management
let messagingState = {
    activeRoutes: new Map(),
    messageHistory: new Map(),
    factionMemberships: new Map(),
    pendingMessages: new Set(),
    messageQueue: [],
    routingTable: new Map(),
    lastSyncTime: null
};

// Message Class Definition
class BlockchainMessage {
    constructor(options = {}) {
        this.id = options.id || generateMessageId();
        this.type = options.type || MESSAGING_CONFIG.MESSAGE_TYPES.DOCUMENT_TRANSFER;
        this.fromNode = options.fromNode;
        this.toNode = options.toNode;
        this.content = options.content || '';
        this.metadata = options.metadata || {};
        this.timestamp = options.timestamp || new Date().toISOString();
        this.routingInfo = this.calculateRoutingInfo();
        this.status = options.status || 'pending';
        this.retryCount = 0;
        this.maxRetries = 3;
    }

    calculateRoutingInfo() {
        if (!this.fromNode || !this.toNode) return null;

        const fromFaction = getFactionForNode(this.fromNode);
        const toFaction = getFactionForNode(this.toNode);

        return {
            routingType: fromFaction === toFaction ? 
                MESSAGING_CONFIG.ROUTING_RULES.SAME_FACTION : 
                MESSAGING_CONFIG.ROUTING_RULES.CROSS_FACTION,
            fromFaction: fromFaction,
            toFaction: toFaction,
            isSameFaction: fromFaction === toFaction,
            requiresExternal: fromFaction !== toFaction,
            priority: this.determinePriority(fromFaction, toFaction)
        };
    }

    determinePriority(fromFaction, toFaction) {
        // Same-faction messages get higher priority for internal coordination
        if (fromFaction === toFaction) return 'high';
        
        // Cross-faction official business
        if (this.type === MESSAGING_CONFIG.MESSAGE_TYPES.DOCUMENT_TRANSFER) return 'high';
        if (this.type === MESSAGING_CONFIG.MESSAGE_TYPES.APPROVAL) return 'medium';
        
        return 'low';
    }

    isValid() {
        return !!(
            this.fromNode && 
            this.toNode && 
            this.fromNode !== this.toNode &&
            this.content &&
            this.type &&
            this.routingInfo
        );
    }

    getDisplayInfo() {
        const fromInfo = BlockchainDashboard.utils.getNodeInfo(this.fromNode);
        const toInfo = BlockchainDashboard.utils.getNodeInfo(this.toNode);
        
        return {
            fromDisplay: `${fromInfo.icon} ${fromInfo.name}`,
            toDisplay: `${toInfo.icon} ${toInfo.name}`,
            routingIcon: this.routingInfo.isSameFaction ? '📨' : '🔗',
            routingLabel: this.routingInfo.isSameFaction ? 'Internal' : 'External',
            priorityIcon: this.routingInfo.priority === 'high' ? '🔴' : 
                         this.routingInfo.priority === 'medium' ? '🟡' : '🟢'
        };
    }
}

// Enhanced Messaging Manager
class MessagingManager {
    constructor() {
        this.initializeFactionMappings();
        this.initializeRoutingTable();
        this.startMessageProcessor();
        
        logActivity('Messaging Manager initialized with same-faction support', 'system');
    }

    initializeFactionMappings() {
        // Map each node to its faction
        Object.entries(BlockchainDashboard.config.NODES).forEach(([nodeId, nodeInfo]) => {
            messagingState.factionMemberships.set(nodeId, nodeInfo.faction);
        });

        logActivity(`Faction mappings initialized: ${messagingState.factionMemberships.size} nodes`, 'info');
    }

    initializeRoutingTable() {
        // Create routing table for efficient message delivery
        MESSAGING_CONFIG.SUPPORTED_FACTIONS.forEach(faction => {
            const factionNodes = this.getNodesForFaction(faction);
            
            factionNodes.forEach(nodeId => {
                const routes = {
                    sameFaction: factionNodes.filter(id => id !== nodeId),
                    crossFaction: this.getNodesForOtherFactions(faction),
                    all: Object.keys(BlockchainDashboard.config.NODES).filter(id => id !== nodeId)
                };
                
                messagingState.routingTable.set(nodeId, routes);
            });
        });

        logActivity('Routing table initialized for same-faction messaging', 'info');
    }

    getNodesForFaction(faction) {
        return Array.from(messagingState.factionMemberships.entries())
            .filter(([nodeId, nodeFaction]) => nodeFaction === faction)
            .map(([nodeId]) => nodeId);
    }

    getNodesForOtherFactions(excludeFaction) {
        return Array.from(messagingState.factionMemberships.entries())
            .filter(([nodeId, nodeFaction]) => nodeFaction !== excludeFaction)
            .map(([nodeId]) => nodeId);
    }

    // Enhanced recipient validation for same-faction messaging
    validateMessageRouting(fromNode, toNode, messageType = 'document_transfer') {
        const validation = {
            isValid: false,
            reason: '',
            routingInfo: null,
            recommendations: []
        };

        // Basic validation
        if (!fromNode || !toNode) {
            validation.reason = 'Source and destination nodes are required';
            return validation;
        }

        if (fromNode === toNode) {
            validation.reason = 'Cannot send message to the same node';
            return validation;
        }

        // Check if nodes exist
        if (!BlockchainDashboard.config.NODES[fromNode]) {
            validation.reason = `Invalid source node: ${fromNode}`;
            return validation;
        }

        if (!BlockchainDashboard.config.NODES[toNode]) {
            validation.reason = `Invalid destination node: ${toNode}`;
            return validation;
        }

        // Create routing info
        const fromFaction = getFactionForNode(fromNode);
        const toFaction = getFactionForNode(toNode);
        const isSameFaction = fromFaction === toFaction;

        validation.routingInfo = {
            fromFaction,
            toFaction,
            isSameFaction,
            routingType: isSameFaction ? 'internal' : 'external',
            priority: isSameFaction ? 'high' : 'medium'
        };

        // Enhanced validation for same-faction messaging
        if (isSameFaction) {
            validation.isValid = true;
            validation.reason = `Same-faction messaging enabled: ${fromFaction}`;
            validation.recommendations.push('Internal messaging - faster processing');
            validation.recommendations.push('Higher priority routing');
        } else {
            validation.isValid = true;
            validation.reason = `Cross-faction messaging enabled: ${fromFaction} → ${toFaction}`;
            validation.recommendations.push('External messaging - formal process');
            validation.recommendations.push('Standard priority routing');
        }

        return validation;
    }

    // Get available recipients for a sender (supports same-faction)
    getAvailableRecipients(senderNode, includeOptions = {}) {
        const routes = messagingState.routingTable.get(senderNode);
        if (!routes) return [];

        const options = {
            includeSameFaction: true,
            includeCrossFaction: true,
            sortByFaction: true,
            ...includeOptions
        };

        let recipients = [];

        if (options.includeSameFaction) {
            recipients = recipients.concat(routes.sameFaction.map(nodeId => ({
                nodeId,
                ...BlockchainDashboard.utils.getNodeInfo(nodeId),
                routingType: 'same-faction',
                priority: 'high'
            })));
        }

        if (options.includeCrossFaction) {
            recipients = recipients.concat(routes.crossFaction.map(nodeId => ({
                nodeId,
                ...BlockchainDashboard.utils.getNodeInfo(nodeId),
                routingType: 'cross-faction',
                priority: 'medium'
            })));
        }

        // Sort by faction if requested
        if (options.sortByFaction) {
            recipients.sort((a, b) => {
                if (a.routingType === b.routingType) {
                    return a.name.localeCompare(b.name);
                }
                return a.routingType === 'same-faction' ? -1 : 1;
            });
        }

        return recipients;
    }

    // Create and queue message for delivery
    async createMessage(options) {
        const message = new BlockchainMessage(options);

        if (!message.isValid()) {
            throw new Error('Invalid message configuration');
        }

        const validation = this.validateMessageRouting(
            message.fromNode, 
            message.toNode, 
            message.type
        );

        if (!validation.isValid) {
            throw new Error(validation.reason);
        }

        // Add routing metadata
        message.metadata.validation = validation;
        message.metadata.queuedAt = new Date().toISOString();

        // Queue for processing
        messagingState.messageQueue.push(message);
        messagingState.pendingMessages.add(message.id);

        // Store in history
        if (!messagingState.messageHistory.has(message.fromNode)) {
            messagingState.messageHistory.set(message.fromNode, []);
        }
        messagingState.messageHistory.get(message.fromNode).push(message);

        logActivity(
            `Message queued: ${message.fromNode} → ${message.toNode} (${message.routingInfo.routingType})`, 
            'blockchain'
        );

        return message;
    }

    // Process message queue
    startMessageProcessor() {
        setInterval(() => {
            this.processMessageQueue();
        }, 2000);

        logActivity('Message processor started', 'system');
    }

    async processMessageQueue() {
        if (messagingState.messageQueue.length === 0) return;

        const message = messagingState.messageQueue.shift();
        
        try {
            await this.deliverMessage(message);
            messagingState.pendingMessages.delete(message.id);
            
            logActivity(
                `Message delivered: ${message.id} (${message.routingInfo.routingType})`, 
                'success'
            );
            
        } catch (error) {
            message.retryCount++;
            
            if (message.retryCount < message.maxRetries) {
                // Re-queue for retry
                messagingState.messageQueue.push(message);
                
                logActivity(
                    `Message retry ${message.retryCount}/${message.maxRetries}: ${message.id}`, 
                    'warning'
                );
            } else {
                // Max retries exceeded
                message.status = 'failed';
                messagingState.pendingMessages.delete(message.id);
                
                logActivity(
                    `Message delivery failed: ${message.id} - ${error.message}`, 
                    'error'
                );
            }
        }
    }

    async deliverMessage(message) {
        // Simulate message delivery via blockchain/API
        const deliveryMethod = message.routingInfo.isSameFaction ? 
            'internal-messaging' : 'external-messaging';

        // For same-faction messages, we might use different endpoints or protocols
        if (message.routingInfo.isSameFaction) {
            return await this.deliverInternalMessage(message);
        } else {
            return await this.deliverExternalMessage(message);
        }
    }

    async deliverInternalMessage(message) {
        // Internal same-faction message delivery
        logActivity(`Delivering internal message: ${message.fromNode} → ${message.toNode}`, 'info');
        
        // Use internal messaging API or direct node communication
        // This could be optimized for same-faction with lower latency
        
        message.status = 'delivered';
        message.metadata.deliveredAt = new Date().toISOString();
        message.metadata.deliveryMethod = 'internal';
        
        return message;
    }

    async deliverExternalMessage(message) {
        // External cross-faction message delivery
        logActivity(`Delivering external message: ${message.fromNode} → ${message.toNode}`, 'info');
        
        // Use standard blockchain transaction for cross-faction
        message.status = 'delivered';
        message.metadata.deliveredAt = new Date().toISOString();
        message.metadata.deliveryMethod = 'external';
        
        return message;
    }

    // Get message history for a node
    getMessageHistory(nodeId, filter = {}) {
        const history = messagingState.messageHistory.get(nodeId) || [];
        
        return history.filter(message => {
            if (filter.type && message.type !== filter.type) return false;
            if (filter.routingType && message.routingInfo.routingType !== filter.routingType) return false;
            if (filter.status && message.status !== filter.status) return false;
            
            return true;
        }).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    }

    // Get messaging statistics
    getMessagingStats(nodeId = null) {
        const stats = {
            totalMessages: 0,
            sameFactionMessages: 0,
            crossFactionMessages: 0,
            pendingMessages: messagingState.pendingMessages.size,
            deliveredMessages: 0,
            failedMessages: 0,
            averageDeliveryTime: 0
        };

        const allMessages = nodeId ? 
            (messagingState.messageHistory.get(nodeId) || []) :
            Array.from(messagingState.messageHistory.values()).flat();

        stats.totalMessages = allMessages.length;

        allMessages.forEach(message => {
            if (message.routingInfo.isSameFaction) {
                stats.sameFactionMessages++;
            } else {
                stats.crossFactionMessages++;
            }

            if (message.status === 'delivered') {
                stats.deliveredMessages++;
            } else if (message.status === 'failed') {
                stats.failedMessages++;
            }
        });

        return stats;
    }
}

// Utility Functions for Messaging
function getFactionForNode(nodeId) {
    return messagingState.factionMemberships.get(nodeId) || 'Unknown';
}

function generateMessageId() {
    return 'msg_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 9);
}

function formatMessageForDisplay(message) {
    const displayInfo = message.getDisplayInfo();
    
    return {
        id: message.id,
        type: message.type,
        from: displayInfo.fromDisplay,
        to: displayInfo.toDisplay,
        content: message.content,
        routing: `${displayInfo.routingIcon} ${displayInfo.routingLabel}`,
        priority: `${displayInfo.priorityIcon} ${message.routingInfo.priority}`,
        status: message.status,
        timestamp: BlockchainDashboard.utils.formatTimestamp(message.timestamp),
        timeAgo: BlockchainDashboard.utils.formatTimeAgo(message.timestamp)
    };
}

// Enhanced UI Functions for Same-Faction Messaging
function updateMessagingUI() {
    // Update any messaging-related UI elements
    updateMessagingStats();
    updateRoutingVisualization();
}

function updateMessagingStats() {
    const stats = messagingManager.getMessagingStats();
    
    // Update stats display if exists
    const statsContainer = document.getElementById('messagingStats');
    if (statsContainer) {
        statsContainer.innerHTML = `
            <div class="stats-grid">
                <div class="stat-item">
                    <div class="stat-value">${stats.totalMessages}</div>
                    <div class="stat-label">Total Messages</div>
                </div>
                <div class="stat-item same-faction">
                    <div class="stat-value">${stats.sameFactionMessages}</div>
                    <div class="stat-label">📨 Internal Messages</div>
                </div>
                <div class="stat-item cross-faction">
                    <div class="stat-value">${stats.crossFactionMessages}</div>
                    <div class="stat-label">🔗 External Messages</div>
                </div>
                <div class="stat-item pending">
                    <div class="stat-value">${stats.pendingMessages}</div>
                    <div class="stat-label">⏳ Pending</div>
                </div>
            </div>
        `;
    }
}

function updateRoutingVisualization() {
    // Create visual representation of routing capabilities
    const routingContainer = document.getElementById('routingVisualization');
    if (!routingContainer) return;

    const originNodes = messagingManager.getNodesForFaction('OriginOrgMSP');
    const destNodes = messagingManager.getNodesForFaction('DestOrgMSP');

    routingContainer.innerHTML = `
        <div class="routing-visualization">
            <div class="faction-group">
                <h4>🏢 Origin Organization (${originNodes.length} nodes)</h4>
                <div class="node-list">
                    ${originNodes.map(nodeId => {
                        const info = BlockchainDashboard.utils.getNodeInfo(nodeId);
                        return `<div class="node-item">${info.icon} ${info.name}</div>`;
                    }).join('')}
                </div>
                <div class="routing-info">
                    <span class="route-type internal">📨 Internal routing enabled</span>
                </div>
            </div>
            
            <div class="routing-arrow">
                <span>📨 ↔️ 🔗</span>
                <div>Same & Cross Faction</div>
            </div>
            
            <div class="faction-group">
                <h4>🏭 Destination Organization (${destNodes.length} nodes)</h4>
                <div class="node-list">
                    ${destNodes.map(nodeId => {
                        const info = BlockchainDashboard.utils.getNodeInfo(nodeId);
                        return `<div class="node-item">${info.icon} ${info.name}</div>`;
                    }).join('')}
                </div>
                <div class="routing-info">
                    <span class="route-type internal">📨 Internal routing enabled</span>
                </div>
            </div>
        </div>
    `;
}

// Initialize Messaging Manager
let messagingManager;

function initializeMessaging() {
    messagingManager = new MessagingManager();
    updateMessagingUI();
    
    // Set up periodic UI updates
    setInterval(updateMessagingUI, 10000);
    
    logActivity('Enhanced messaging system initialized with same-faction support', 'success');
}

// Export messaging functions to global scope
window.MessagingSystem = {
    manager: null, // Will be set after initialization
    createMessage: (options) => messagingManager?.createMessage(options),
    validateRouting: (from, to, type) => messagingManager?.validateMessageRouting(from, to, type),
    getAvailableRecipients: (sender, options) => messagingManager?.getAvailableRecipients(sender, options),
    getMessageHistory: (nodeId, filter) => messagingManager?.getMessageHistory(nodeId, filter),
    getStats: (nodeId) => messagingManager?.getMessagingStats(nodeId),
    utils: {
        getFactionForNode,
        generateMessageId,
        formatMessageForDisplay
    }
};

// Initialize messaging when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        setTimeout(initializeMessaging, 1000); // Allow other systems to initialize first
    });
} else {
    setTimeout(initializeMessaging, 1000);
}

console.log('✅ Enhanced Messaging System loaded with same-faction support');
