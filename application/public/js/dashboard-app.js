'use strict';

document.addEventListener('DOMContentLoaded', () => {

    // --- 1. API Communication ---
    const api = {
        async fetchNodes() {
            const response = await fetch('/nodes');
            if (!response.ok) throw new Error('Failed to fetch nodes from the network.');
            return response.json();
        },
        async doHealthCheck() {
            const response = await fetch('/health');
            if (!response.ok) throw new Error('Health check request failed.');
            return response.json();
        },
        async fetchDocumentsForNode(nodeId) {
            if (!nodeId) throw new Error('Node ID is required to fetch documents.');
            const response = await fetch(`/nodes/${nodeId}/documents`);
            if (!response.ok) throw new Error(`Failed to fetch documents for node ${nodeId}.`);
            return response.json();
        },
        async sendDocument(formData, senderNode, recipientNode) {
            const response = await fetch(`/nodes/${senderNode}/send-to/${recipientNode}`, {
                method: 'POST',
                body: formData,
            });
            const responseData = await response.json();
            if (!response.ok) throw new Error(responseData.error || 'Failed to send document.');
            return responseData;
        },
        async approveDocument(approverNode, docId, message = '') {
            const response = await fetch(`/nodes/${approverNode}/approve/${docId}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message })
            });
            const responseData = await response.json();
            if (!response.ok) throw new Error(responseData.error || 'Failed to approve document.');
            return responseData;
        },
        async rejectDocument(rejecterNode, docId, reason) {
            if (!reason) throw new Error('A reason is required to reject a document.');
            const response = await fetch(`/nodes/${rejecterNode}/reject/${docId}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ reason })
            });
            const responseData = await response.json();
            if (!response.ok) throw new Error(responseData.error || 'Failed to reject document.');
            return responseData;
        },
        async fetchLogFiles() {
            const response = await fetch('/api/logs/list');
            if (!response.ok) throw new Error('Failed to fetch log files.');
            return response.json();
        },
        async downloadLogFile(logType, date) {
            const response = await fetch(`/api/logs/download/${logType}?date=${date}`);
            if (!response.ok) throw new Error(`Log file download failed: ${response.statusText}`);
            return response.blob();
        }
    };

    // --- 2. DOM Elements and State ---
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
        modalConfirmBtn: document.getElementById('modalConfirmBtn'),
        summarySender: document.getElementById('summarySender'),
        summaryRecipient: document.getElementById('summaryRecipient'),
        summaryViewers: document.getElementById('summaryViewers'),
        logDateFilter: document.getElementById('logDateFilter'),
        logFilesList: document.getElementById('logFilesList'),
        refreshLogsBtn: document.getElementById('refreshLogsBtn'),
    };
    let uiState = { allNodes: [], isFormSubmitting: false };
    
    // --- 3. Core UI Functions ---
    const showLoading = (show, message = 'Processing...') => {
        elements.loadingText.textContent = message;
        elements.loadingOverlay.style.display = show ? 'flex' : 'none';
    };

    const showNotification = (message, type = 'info') => {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        elements.notificationContainer.appendChild(notification);
        setTimeout(() => notification.remove(), 5000);
    };

    const updateTime = () => {
        elements.currentTime.textContent = new Date().toLocaleTimeString('en-US', { timeZone: 'Asia/Seoul' });
    };

    const populateNodeDisplayList = () => {
        const originNodes = uiState.allNodes.filter(n => n.faction === 'origin');
        const destNodes = uiState.allNodes.filter(n => n.faction === 'dest');
        elements.nodeDisplayOrigin.innerHTML = originNodes.map(node => `<span class="node-label">${node.icon} ${node.name}</span>`).join('');
        elements.nodeDisplayDest.innerHTML = destNodes.map(node => `<span class="node-label">${node.icon} ${node.name}</span>`).join('');
    };

    const populateNodeSelectors = () => {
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
    };

    const updateActionSummary = () => {
        const senderId = elements.senderNodeSelect.value;
        const recipientId = elements.recipientNodeSelect.value;
        const checkedViewers = Array.from(document.querySelectorAll('#allowedViewers input:checked'));

        if (senderId) {
            const senderInfo = uiState.allNodes.find(n => n.id === senderId);
            elements.summarySender.innerHTML = `${senderInfo.icon} ${senderInfo.name}`;
            elements.summarySender.classList.remove('placeholder');
        } else {
            elements.summarySender.textContent = 'Select a sender...';
            elements.summarySender.classList.add('placeholder');
        }

        if (recipientId) {
            const recipientInfo = uiState.allNodes.find(n => n.id === recipientId);
            elements.summaryRecipient.innerHTML = `${recipientInfo.icon} ${recipientInfo.name}`;
            elements.summaryRecipient.classList.remove('placeholder');
        } else {
            elements.summaryRecipient.textContent = 'Select a recipient...';
            elements.summaryRecipient.classList.add('placeholder');
        }

        if (checkedViewers.length > 0) {
            elements.summaryViewers.innerHTML = checkedViewers.map(checkbox => {
                const viewerInfo = uiState.allNodes.find(n => n.id === checkbox.value);
                return `<span class="viewer-tag">${viewerInfo.icon} ${viewerInfo.name}</span>`;
            }).join('');
            elements.summaryViewers.classList.remove('placeholder');
        } else {
            elements.summaryViewers.textContent = 'Select viewers...';
            elements.summaryViewers.classList.add('placeholder');
        }
    };

    const updateAllowedViewers = () => {
        const senderId = elements.senderNodeSelect.value;
        const recipientId = elements.recipientNodeSelect.value;
        if (!senderId || !recipientId) {
            elements.allowedViewers.innerHTML = '<small>Select a sender and recipient to see viewer options.</small>';
        } else {
            const viewerNodes = uiState.allNodes.filter(node => node.id !== senderId && node.id !== recipientId);
            if (viewerNodes.length > 0) {
                elements.allowedViewers.innerHTML = viewerNodes.map(node => `
                    <div class="checkbox-item">
                        <input type="checkbox" id="viewer-${node.id}" name="allowedViewers" value="${node.id}">
                        <label for="viewer-${node.id}">${node.icon} ${node.name}</label>
                    </div>`).join('');
            } else {
                elements.allowedViewers.innerHTML = '<small>No other viewers available.</small>';
            }
        }
        updateActionSummary();
    };

    const displayDocuments = (docsData, viewingNodeId) => {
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
                    <button class="btn btn-sm btn-success" onclick="Dashboard.showActionModal('approve', '${doc.docID}', '${viewingNodeId}')">✅ Approve</button>
                    <button class="btn btn-sm btn-danger" onclick="Dashboard.showActionModal('reject', '${doc.docID}', '${viewingNodeId}')">❌ Reject</button>
                </div>` : '';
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
                </div>`;
        }).join('');
    };

    const displayLogFiles = (logData) => {
        if (!logData.success || !logData.logs) {
            elements.logFilesList.innerHTML = '<small>Could not load log files.</small>';
            return;
        }
        if (logData.logs.length === 0) {
            elements.logFilesList.innerHTML = '<small>No log files found on the server.</small>';
            return;
        }

        const formatBytes = (bytes, decimals = 2) => {
            if (bytes === 0) return '0 Bytes';
            const k = 1024;
            const dm = decimals < 0 ? 0 : decimals;
            const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
            const i = Math.floor(Math.log(bytes) / Math.log(k));
            return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
        };

        elements.logFilesList.innerHTML = logData.logs.map(log => `
            <div class="log-file-item">
                <span>📄 ${log.filename} (${formatBytes(log.size)})</span>
                <button class="btn btn-sm" onclick="Dashboard.downloadLog('${log.type}', '${log.date}')">📥 Download</button>
            </div>
        `).join('');
    };

    // --- 4. Event Handlers ---
    const handlers = {
        handleSenderChange: () => {
            const selectedSenderId = elements.senderNodeSelect.value;
            elements.recipientNodeSelect.innerHTML = '<option value="">Choose a recipient...</option>';
            if (!selectedSenderId) {
                elements.recipientNodeSelect.disabled = true;
            } else {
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
            }
            updateAllowedViewers();
        },
        handleDocumentSend: async (event) => {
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
                elements.documentFile.value = '';
            } catch (error) {
                showNotification(`Error: ${error.message}`, 'error');
            } finally {
                uiState.isFormSubmitting = false;
                showLoading(false);
            }
        },
        handleViewingNodeChange: async () => {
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
        },
        performHealthCheck: async () => {
            showLoading(true, 'Performing health check...');
            try {
                const health = await api.doHealthCheck();
                elements.networkStatus.textContent = `🟢 ${health.status}`;
                elements.managementOutput.textContent = JSON.stringify(health, null, 2);
            } catch (error) {
                elements.networkStatus.textContent = `🔴 OFFLINE`;
                elements.managementOutput.textContent = `Health check failed:\n${error.message}`;
            } finally {
                showLoading(false);
            }
        },
        handleModalConfirm: async () => {
            const { action, docId, viewingNodeId } = elements.modalConfirmBtn.dataset;
            const comment = elements.modalComment.value;
            if (action === 'reject' && !comment.trim()) {
                return showNotification('A reason is required to reject.', 'warning');
            }
            window.Dashboard.hideActionModal();
            showLoading(true, `${action === 'approve' ? 'Approving' : 'Rejecting'} document...`);
            try {
                if (action === 'approve') {
                    await api.approveDocument(viewingNodeId, docId, comment);
                    showNotification('Document approved successfully!', 'success');
                } else {
                    await api.rejectDocument(viewingNodeId, docId, comment);
                    showNotification('Document rejected.', 'success');
                }
                await handlers.handleViewingNodeChange();
            } catch (error) {
                showNotification(`Action failed: ${error.message}`, 'error');
            } finally {
                showLoading(false);
            }
        },
        handleRefreshLogs: async () => {
            showLoading(true, 'Fetching log files...');
            try {
                const logData = await api.fetchLogFiles();
                displayLogFiles(logData);
            } catch (error) {
                showNotification(error.message, 'error');
                elements.logFilesList.innerHTML = '<small>Error loading log files.</small>';
            } finally {
                showLoading(false);
            }
        }
    };
    
    // --- 5. Global Interface and Initialization ---
    window.Dashboard = {
        showActionModal: (action, docId, viewingNodeId) => {
            elements.actionModal.style.display = 'flex';
            elements.modalConfirmBtn.dataset.action = action;
            elements.modalConfirmBtn.dataset.docId = docId;
            elements.modalConfirmBtn.dataset.viewingNodeId = viewingNodeId;
            if (action === 'approve') {
                elements.modalTitle.textContent = 'Approve Document';
                elements.modalPromptText.textContent = 'You may add an optional comment.';
                elements.modalComment.placeholder = 'Optional comment...';
            } else {
                elements.modalTitle.textContent = 'Reject Document';
                elements.modalPromptText.textContent = 'Please provide a mandatory reason.';
                elements.modalComment.placeholder = 'Mandatory reason...';
            }
        },
        hideActionModal: () => {
            elements.actionModal.style.display = 'none';
            elements.modalComment.value = '';
        },
        downloadLog: async (logType, date) => {
            const selectedDate = elements.logDateFilter.value || date;
            showLoading(true, `Downloading ${logType} log for ${selectedDate}...`);
            try {
                const blob = await api.downloadLogFile(logType, selectedDate);
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.style.display = 'none';
                a.href = url;
                a.download = `${logType}-${date}.log`;
                document.body.appendChild(a);
                a.click();
                window.URL.revokeObjectURL(url);
                a.remove();
                showNotification('Log file download started.', 'success');
            } catch (error) {
                showNotification(`Download failed: ${error.message}`, 'error');
            } finally {
                showLoading(false);
            }
        }
    };

    const init = async () => {
        elements.sendDocumentForm.addEventListener('submit', handlers.handleDocumentSend);
        elements.viewingNode.addEventListener('change', handlers.handleViewingNodeChange);
        elements.healthCheckBtn.addEventListener('click', handlers.performHealthCheck);
        elements.clearOutputBtn.addEventListener('click', () => { elements.managementOutput.textContent = ''; });
        elements.senderNodeSelect.addEventListener('change', handlers.handleSenderChange);
        elements.recipientNodeSelect.addEventListener('change', updateAllowedViewers);
        elements.allowedViewers.addEventListener('change', updateActionSummary);
        elements.modalCloseBtn.addEventListener('click', window.Dashboard.hideActionModal);
        elements.modalCancelBtn.addEventListener('click', window.Dashboard.hideActionModal);
        elements.modalConfirmBtn.addEventListener('click', handlers.handleModalConfirm);
        window.addEventListener('click', (event) => { if (event.target == elements.actionModal) window.Dashboard.hideActionModal(); });
        elements.refreshLogsBtn.addEventListener('click', handlers.handleRefreshLogs);
        
        const today = new Date().toISOString().split('T')[0];
        elements.logDateFilter.value = today;

        updateTime();
        setInterval(updateTime, 1000);
        await handlers.performHealthCheck().catch(err => showNotification('Initial health check failed.', 'error'));
        try {
            showLoading(true, 'Fetching network configuration...');
            const nodeData = await api.fetchNodes();
            uiState.allNodes = nodeData.nodes;
            populateNodeSelectors();
            populateNodeDisplayList();
            updateActionSummary();
            await handlers.handleRefreshLogs();
        } catch (error) {
            showNotification(error.message, 'error');
        } finally {
            showLoading(false);
        }
    };
    init();
});