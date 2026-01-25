// Popup script for Depop to Pirate Ship extension

document.addEventListener('DOMContentLoaded', init);

async function init() {
  try {
    const shipment = await getStoredShipment();
    
    if (shipment) {
      showLoadedState(shipment);
    } else {
      showEmptyState();
    }
  } catch (error) {
    showErrorState(error.message);
  }

  // Set up button handlers
  document.getElementById('copy-btn')?.addEventListener('click', copyToClipboard);
  document.getElementById('clear-btn')?.addEventListener('click', clearStorage);

  // Listen for storage changes
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.lastCapturedShipment) {
      const shipment = changes.lastCapturedShipment.newValue;
      if (shipment) {
        showLoadedState(shipment);
      } else {
        showEmptyState();
      }
    }
  });
}

async function getStoredShipment() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['lastCapturedShipment'], (result) => {
      resolve(result.lastCapturedShipment || null);
    });
  });
}

function showState(stateId) {
  document.querySelectorAll('.state').forEach(el => {
    el.classList.add('hidden');
  });
  document.getElementById(stateId)?.classList.remove('hidden');
}

function showEmptyState() {
  showState('empty-state');
}

function showLoadedState(shipment) {
  showState('loaded-state');

  // Display formatted address
  const addressDisplay = document.getElementById('address-display');
  if (addressDisplay) {
    addressDisplay.textContent = formatAddress(shipment);
  }

  // Display capture time
  const captureTime = document.getElementById('capture-time');
  if (captureTime && shipment.capturedAt) {
    const date = new Date(shipment.capturedAt);
    captureTime.textContent = `Captured: ${date.toLocaleString()}`;
  }

  // Display order ID
  const orderId = document.getElementById('order-id');
  if (orderId) {
    orderId.textContent = shipment.orderId ? `Order: ${shipment.orderId}` : '';
  }
}

function showErrorState(message) {
  showState('error-state');
  const errorMessage = document.getElementById('error-message');
  if (errorMessage) {
    errorMessage.textContent = message;
  }
}

function formatAddress(shipment) {
  if (!shipment?.address) return 'No address data';

  const { buyer, address } = shipment;
  const lines = [];

  if (buyer?.fullName) lines.push(buyer.fullName);
  if (address.line1) lines.push(address.line1);
  if (address.line2) lines.push(address.line2);

  const cityLine = [
    address.city,
    address.state,
    address.postalCode
  ].filter(Boolean).join(', ');
  if (cityLine) lines.push(cityLine);

  if (address.country && address.country !== 'US' && address.country !== 'United States') {
    lines.push(address.country);
  }

  return lines.join('\n');
}

async function copyToClipboard() {
  const shipment = await getStoredShipment();
  if (!shipment) return;

  const text = formatAddress(shipment);
  
  try {
    await navigator.clipboard.writeText(text);
    
    // Show feedback
    const btn = document.getElementById('copy-btn');
    const originalText = btn.textContent;
    btn.textContent = '✓ Copied!';
    btn.disabled = true;
    
    setTimeout(() => {
      btn.textContent = originalText;
      btn.disabled = false;
    }, 1500);
  } catch (error) {
    console.error('Failed to copy:', error);
  }
}

async function clearStorage() {
  if (!confirm('Clear the captured address?')) return;

  await new Promise((resolve) => {
    chrome.storage.local.set({ lastCapturedShipment: null }, resolve);
  });

  showEmptyState();
}
