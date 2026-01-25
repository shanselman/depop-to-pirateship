// Background service worker for Depop to Pirate Ship extension
// Manifest V3 - minimal background logic, most work done in content scripts

const DEBUG = true;

function log(...args) {
  if (DEBUG) console.log('[DepopToPirate:BG]', ...args);
}

// Listen for installation
chrome.runtime.onInstalled.addListener((details) => {
  log('Extension installed:', details.reason);
  
  // Initialize storage with empty state
  chrome.storage.local.get(['lastCapturedShipment'], (result) => {
    if (!result.lastCapturedShipment) {
      chrome.storage.local.set({ lastCapturedShipment: null });
      log('Initialized empty shipment storage');
    }
  });
});

// Handle messages from content scripts if needed
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  log('Received message:', message, 'from:', sender.tab?.url);
  
  if (message.type === 'SHIPMENT_CAPTURED') {
    log('Shipment captured:', message.data?.orderId);
    
    // Open Pirate Ship in new tab
    if (message.openPirateShip) {
      chrome.tabs.create({ 
        url: 'https://ship.pirateship.com/ship/single',
        active: true
      });
    }
    
    sendResponse({ success: true });
  }
  
  return true; // Keep channel open for async response
});
