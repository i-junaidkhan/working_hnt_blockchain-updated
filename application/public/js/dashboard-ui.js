'use strict';

// DOM Element Cache
const elements = {
    sendDocumentForm: document.getElementById('sendDocumentForm'),
    documentFile: document.getElementById('documentFile'),
    senderNodeSelect: document.getElementById('senderNodeSelect'),
    recipientNodeSelect: document.getElementById('recipientNodeSelect'),
    viewingNode: document.getElementById('viewingNode'),
    allowedViewers: document.getElementById('allowedViewers'),
    documentsContainer: document.getElementById('documentsContainer'),
    managementOutput: document.getElementById('managementOutput'),
    notificationContainer: document.getElementById('notificationContainer'),
    loadingOverlay: document.getElementById('loadingOverlay'),
    loadingText: document.getElementById('loadingText'),
    messagingTypeInfo: document.getElementById('messagingTypeInfo'),
    networkStatus: document.getElementById('networkStatus'),
    currentTime: document.getElementById('currentTime'),
    healthCheckBtn: document.getElementById('healthCheckBtn'),
    clearOutputBtn: document.getElementById('clearOutputBtn'),
    nodeDisplayOrigin: document.getElementById('nodeDisplayOrigin'),
    nodeDisplayDest: document.getElementById('nodeDisplayDest'),
    actionModal: document.getElementById('actionModal'),
    modalTitle: document.getElementById('modalTitle'),
    modalPromptText: document.getElementById('modalPromptText'),
    modalComment: document.getElementById('modalComment'),
    modalCloseBtn: document.getElementById('modalCloseBtn'),
    modalCancelBtn: document.getElementById('modalCancelBtn'),
    modalConfirmBtn: document.getElementById('modalConfirmBtn')
};

// UI State
let uiState = { allNodes: [], isFormSubmitting: false };

function populateNodeDisplayList() {
    if (!elements.nodeDisplayOrigin || !elements.nodeDisplayDest) return;

    const originNodes = uiState.allNodes.filter(n => n.faction === 'origin');
    const destNodes = uiState.allNodes.filter(n => n.faction === 'dest');

    elements.nodeDisplayOrigin.innerHTML = `<h4>🏢 Origin Organization</h4>`;
    originNodes.forEach(node => {
        elements.nodeDisplayOrigin.innerHTML += `<span class="node-label">${node.icon} ${node.name}</span>`;
    });

    elements.nodeDisplayDest.innerHTML = `<h4>🏭 Destination Organization</h4>`;
    destNodes.forEach(node => {
        elements.nodeDisplayDest.innerHTML += `<span class="node-label">${node.icon} ${node.name}</span>`;
    });
}

function populateNodeSelectors() {
    if (!elements.senderNodeSelect || !elements.viewingNode) return;
    elements.senderNodeSelect.innerHTML = '<option value="">Choose a sender...</option>';
    elements.viewingNode.innerHTML = '<option value="">Choose a node...</option>';
    const originNodes = uiState.allNodes.filter(n => n.faction === 'origin');
    const destNodes = uiState.allNodes.filter(n => n.faction === 'dest');
    const createOptGroup = (label, nodes) => {
        const optGroup = document.createElement('optgroup');
        optGroup.label = label;
        nodes.forEach(node => {
            const option = document.createElement('option');
            option.value = node.id;
            option.textContent = `${node.icon} ${node.name}`;
            optGroup.appendChild(option);
        });
        return optGroup;
    };
    elements.senderNodeSelect.appendChild(createOptGroup('🏢 Origin Organization', originNodes));
    elements.viewingNode.appendChild(createOptGroup('🏢 Origin Organization', originNodes));
    elements.viewingNode.appendChild(createOptGroup('🏭 Destination Organization', destNodes));
}

function handleSenderChange() {
    const selectedSenderId = elements.senderNodeSelect.value;
    elements.recipientNodeSelect.innerHTML = '<option value="">Choose a recipient...</option>';
    if (!selectedSenderId) {
        elements.recipientNodeSelect.disabled = true;
        updateAllowedViewers(); // Clear viewers
        return;
    }
    elements.recipientNodeSelect.disabled = false;
    const otherOriginNodes = uiState.allNodes.filter(n => n.faction === 'origin' && n.id !== selectedSenderId);
    const destNodes = uiState.allNodes.filter(n => n.faction === 'dest');
    const createOptGroup = (label, nodes) => {
        const optGroup = document.createElement('optgroup');
        optGroup.label = label;
        nodes.forEach(node => {
            const option = document.createElement('option');
            option.value = node.id;
            option.textContent = `${node.icon} ${node.name}`;
            optGroup.appendChild(option);
        });
        return optGroup;
    };
    if (otherOriginNodes.length > 0) {
        elements.recipientNodeSelect.appendChild(createOptGroup('🏢 Origin Organization', otherOriginNodes));
    }
    elements.recipientNodeSelect.appendChild(createOptGroup('🏭 Destination Organization', destNodes));
    updateAllowedViewers(); // Update viewers
}

function updateAllowedViewers() {
    const senderId = elements.senderNodeSelect.value;
    const recipientId = elements.recipientNodeSelect.value;

    if (!senderId || !recipientId) {
        elements.allowedViewers.innerHTML = '<small>Select a sender and recipient to see viewer options.</small>';
        return;
    }
    
    // MODIFIED LOGIC: Get all nodes except the sender and recipient.
    const uniqueViewerNodes = uiState.allNodes.filter(node => node.id !== senderId && node.id !== recipientId); 
    
    if (uniqueViewerNodes.length === 0) {
        elements.allowedViewers.innerHTML = '<small>No other viewers available in the network.</small>';
        return;
    }
    
    elements.allowedViewers.innerHTML = '';
    uniqueViewerNodes.forEach(node => {
        elements.allowedViewers.innerHTML += `
            <div class="checkbox-item">
                <input type="checkbox" id="viewer-${node.id}" name="allowedViewers" value="${node.id}">
                <label for="viewer-${node.id}">${node.icon} ${node.name}</label>
            </div>
        `;
    });
}

async function handleDocumentSend(event) {
    event.preventDefault();
    if (uiState.isFormSubmitting) return;

    const senderNode = elements.senderNodeSelect.value;
    const recipientNode = elements.recipientNodeSelect.value;
    const file = elements.documentFile.files[0];

    if (!senderNode || !recipientNode || !file) {
        return showNotification('Please select a sender, recipient, and file.', 'warning');
    }
    
    const selectedViewers = Array.from(document.querySelectorAll('#allowedViewers input:checked')).map(cb => cb.value);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('allowedViewers', JSON.stringify(selectedViewers));

    uiState.isFormSubmitting = true;
    showLoading(true, 'Sending document...');
    
    try {
        const result = await api.sendDocument(formData, senderNode, recipientNode);
        showNotification(`Success! Document sent with ID: ${result.docID.substring(0,12)}...`, 'success');
        elements.sendDocumentForm.reset();
        handleSenderChange(); 
    } catch (error) {
        showNotification(`Error: ${error.message}`, 'error');
    } finally {
        uiState.isFormSubmitting = false;
        showLoading(false);
    }
}

async function handleViewingNodeChange() {
    const nodeId = elements.viewingNode.value;
    if (!nodeId) {
        elements.documentsContainer.innerHTML = '<p class="placeholder-text">Select a node to view its documents</p>';
        return;
    }

    showLoading(true, `Fetching documents for ${nodeId}...`);
    try {
        const data = await api.fetchDocumentsForNode(nodeId);
        displayDocuments(data, nodeId);
    } catch (error) {
        showNotification(error.message, 'error');
        elements.documentsContainer.innerHTML = '<p class="placeholder-text">Could not load documents.</p>';
    } finally {
        showLoading(false);
    }
}

function displayDocuments(docsData, viewingNodeId) {
    const { documents } = docsData;
    if (!documents || documents.length === 0) {
        elements.documentsContainer.innerHTML = '<p class="placeholder-text">No documents found for this node.</p>';
        return;
    }
    elements.documentsContainer.innerHTML = documents.map(doc => {
        const sender = uiState.allNodes.find(n => n.id === doc.senderNode)?.name || doc.senderNode;
        const recipient = uiState.allNodes.find(n => n.id === doc.recipientNode)?.name || doc.recipientNode;
        const canAct = doc.recipientNode === viewingNodeId && doc.status === 'pending';
        
        const actionButtons = canAct ? `
            <div class="doc-actions">
                <button class="btn btn-sm btn-success" onclick="showActionModal('approve', '${doc.docID}', '${viewingNodeId}')">✅ Approve</button>
                <button class="btn btn-sm btn-danger" onclick="showActionModal('reject', '${doc.docID}', '${viewingNodeId}')">❌ Reject</button>
            </div>
        ` : '';

        return `
            <div class="document-item status-${doc.status || 'pending'}">
                <div class="doc-icon">📄</div>
                <div class="doc-info">
                    <strong>${doc.fileName}</strong>
                    <small>ID: ${doc.docID.substring(0, 12)}...</small>
                    <small>From: ${sender} To: ${recipient}</small>
                </div>
                <div class="doc-status">${doc.status || 'pending'}</div>
                ${actionButtons}
            </div>
        `;
    }).join('');
}

async function performHealthCheck() {
    showLoading(true, 'Performing health check...');
    try {
        const health = await api.doHealthCheck();
        if (elements.networkStatus) elements.networkStatus.textContent = `🟢 ${health.status}`;
        if (elements.managementOutput) elements.managementOutput.textContent = JSON.stringify(health, null, 2);
        showNotification('Health check completed', 'success');
    } catch (error) {
        if (elements.networkStatus) elements.networkStatus.textContent = `🔴 OFFLINE`;
        if (elements.managementOutput) elements.managementOutput.textContent = `Health check failed:\n${error.message}`;
        showNotification('Health check failed.', 'error');
    } finally {
        showLoading(false);
    }
}

function showActionModal(action, docId, viewingNodeId) {
    elements.actionModal.style.display = 'flex';
    elements.modalConfirmBtn.dataset.action = action;
    elements.modalConfirmBtn.dataset.docId = docId;
    elements.modalConfirmBtn.dataset.viewingNodeId = viewingNodeId;

    if (action === 'approve') {
        elements.modalTitle.textContent = 'Approve Document';
        elements.modalPromptText.textContent = 'You may add an optional comment before approving.';
        elements.modalComment.placeholder = 'Optional comment...';
    } else {
        elements.modalTitle.textContent = 'Reject Document';
        elements.modalPromptText.textContent = 'Please provide a mandatory reason for rejection.';
        elements.modalComment.placeholder = 'Mandatory reason...';
    }
}

function hideActionModal() {
    elements.actionModal.style.display = 'none';
    elements.modalComment.value = ''; // Clear textarea
}

async function handleModalConfirm() {
    const { action, docId, viewingNodeId } = elements.modalConfirmBtn.dataset;
    const comment = elements.modalComment.value;

    if (action === 'reject' && !comment.trim()) {
        showNotification('A reason is required to reject.', 'warning');
        return;
    }

    hideActionModal();
    showLoading(true, `${action === 'approve' ? 'Approving' : 'Rejecting'} document...`);

    try {
        if (action === 'approve') {
            await api.approveDocument(viewingNodeId, docId, comment);
            showNotification('Document approved successfully!', 'success');
        } else {
            await api.rejectDocument(viewingNodeId, docId, comment);
            showNotification('Document rejected.', 'success');
        }
        await handleViewingNodeChange(); // Refresh list
    } catch (error) {
        showNotification(`Action failed: ${error.message}`, 'error');
    } finally {
        showLoading(false);
    }
}

function showLoading(show, message = 'Processing...') {
    if (elements.loadingOverlay) {
        if (elements.loadingText) elements.loadingText.textContent = message;
        elements.loadingOverlay.style.display = show ? 'flex' : 'none';
    }
}

function showNotification(message, type = 'info', duration = 5000) {
    if (!elements.notificationContainer) return;
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    elements.notificationContainer.appendChild(notification);
    if (typeof logActivity === 'function') {
        logActivity(`Notification: ${message}`, type);
    }
    setTimeout(() => notification.remove(), duration);
}

async function initDashboard() {
    // Event Listeners
    elements.sendDocumentForm?.addEventListener('submit', handleDocumentSend);
    elements.viewingNode?.addEventListener('change', handleViewingNodeChange);
    elements.healthCheckBtn?.addEventListener('click', performHealthCheck);
    elements.clearOutputBtn?.addEventListener('click', () => {
        if (elements.managementOutput) elements.managementOutput.textContent = '';
    });
    elements.senderNodeSelect?.addEventListener('change', handleSenderChange);
    elements.recipientNodeSelect?.addEventListener('change', updateAllowedViewers);
    elements.modalCloseBtn?.addEventListener('click', hideActionModal);
    elements.modalCancelBtn?.addEventListener('click', hideActionModal);
    elements.modalConfirmBtn?.addEventListener('click', handleModalConfirm);
    window.addEventListener('click', (event) => {
        if (event.target == elements.actionModal) {
            hideActionModal();
        }
    });

    // Initial Data Load
    updateTime();
    setInterval(updateTime, 1000);
    await performHealthCheck();
    try {
        showLoading(true, 'Fetching network configuration...');
        const nodeData = await api.fetchNodes();
        uiState.allNodes = nodeData.nodes;
        populateNodeSelectors();
        populateNodeDisplayList(); 
    } catch (error) {
        showNotification(error.message, 'error');
        if (elements.senderNodeSelect) elements.senderNodeSelect.innerHTML = '<option value="">Error loading nodes</option>';
        if (elements.viewingNode) elements.viewingNode.innerHTML = '<option value="">Error loading nodes</option>';
    } finally {
        showLoading(false);
    }
}

// Start the dashboard
document.addEventListener('DOMContentLoaded', initDashboard);