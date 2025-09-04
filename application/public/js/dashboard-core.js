'use strict';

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
        if (!response.ok) {
            throw new Error(responseData.error || 'Failed to send document.');
        }
        return responseData;
    },

    // --- MODIFIED: Added 'message' parameter ---
    async approveDocument(approverNode, docId, message = '') {
        const response = await fetch(`/nodes/${approverNode}/approve/${docId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message }) // Send the message in the body
        });
        const responseData = await response.json();
        if (!response.ok) {
            throw new Error(responseData.error || 'Failed to approve document.');
        }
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
        if (!response.ok) {
            throw new Error(responseData.error || 'Failed to reject document.');
        }
        return responseData;
    }
};