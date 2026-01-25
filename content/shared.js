// Shared utilities for Depop to Pirate Ship extension

const DEBUG = true;
const LOG_PREFIX = '[DepopToPirate]';

function log(...args) {
  if (DEBUG) console.log(LOG_PREFIX, ...args);
}

function logError(...args) {
  console.error(LOG_PREFIX, ...args);
}

/**
 * Create a styled button element
 */
function createButton(options) {
  const {
    text,
    onClick,
    className = '',
    style = 'primary', // 'primary' | 'secondary'
    disabled = false,
    id = null
  } = options;

  const button = document.createElement('button');
  button.textContent = text;
  button.className = `dtp-button dtp-button--${style} ${className}`.trim();
  button.disabled = disabled;
  if (id) button.id = id;
  
  button.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!button.disabled) {
      onClick(e);
    }
  });

  return button;
}

/**
 * Show a toast notification
 */
function showToast(message, type = 'success', duration = 3000) {
  // Remove existing toast
  const existing = document.querySelector('.dtp-toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = `dtp-toast dtp-toast--${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  // Trigger animation
  requestAnimationFrame(() => {
    toast.classList.add('dtp-toast--visible');
  });

  // Auto-remove
  setTimeout(() => {
    toast.classList.remove('dtp-toast--visible');
    setTimeout(() => toast.remove(), 300);
  }, duration);

  return toast;
}

/**
 * Normalize text: trim whitespace, collapse multiple spaces
 */
function normalizeText(str) {
  if (!str) return '';
  return str.trim().replace(/\s+/g, ' ');
}

/**
 * Format address block for display
 */
function formatAddressBlock(shipment) {
  if (!shipment?.address) return '';
  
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

/**
 * Set input value in a way that works with React controlled components
 */
function setInputValue(input, value) {
  if (!input) {
    logError('setInputValue: input is null');
    return false;
  }

  // Focus the input
  input.focus();
  
  // Get the native value setter
  const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype, 'value'
  )?.set;
  
  const nativeTextAreaValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype, 'value'
  )?.set;

  // Use native setter to bypass React's synthetic handling
  if (input.tagName === 'TEXTAREA' && nativeTextAreaValueSetter) {
    nativeTextAreaValueSetter.call(input, value);
  } else if (nativeInputValueSetter) {
    nativeInputValueSetter.call(input, value);
  } else {
    input.value = value;
  }

  // Dispatch events to trigger React state updates
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  input.dispatchEvent(new Event('blur', { bubbles: true }));

  log(`Set input value: "${value.substring(0, 20)}${value.length > 20 ? '...' : ''}"`);
  return true;
}

/**
 * Set select/dropdown value
 */
function setSelectValue(select, value) {
  if (!select) {
    logError('setSelectValue: select is null');
    return false;
  }

  select.focus();
  
  // Try to find matching option
  const options = Array.from(select.options);
  const match = options.find(opt => 
    opt.value === value || 
    opt.textContent.trim().toLowerCase() === value.toLowerCase() ||
    opt.value.toLowerCase() === value.toLowerCase()
  );

  if (match) {
    select.value = match.value;
  } else {
    select.value = value;
  }

  select.dispatchEvent(new Event('change', { bubbles: true }));
  log(`Set select value: "${value}"`);
  return true;
}

/**
 * Wait for an element to appear in the DOM
 */
function waitForElement(selector, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(selector);
    if (existing) {
      resolve(existing);
      return;
    }

    const observer = new MutationObserver((mutations, obs) => {
      const el = document.querySelector(selector);
      if (el) {
        obs.disconnect();
        resolve(el);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    setTimeout(() => {
      observer.disconnect();
      reject(new Error(`Timeout waiting for: ${selector}`));
    }, timeout);
  });
}

/**
 * Storage helpers
 */
const Storage = {
  async getShipment() {
    return new Promise((resolve) => {
      chrome.storage.local.get(['lastCapturedShipment'], (result) => {
        resolve(result.lastCapturedShipment || null);
      });
    });
  },

  async saveShipment(shipment) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ lastCapturedShipment: shipment }, () => {
        log('Shipment saved to storage');
        resolve(true);
      });
    });
  },

  async clearShipment() {
    return new Promise((resolve) => {
      chrome.storage.local.set({ lastCapturedShipment: null }, () => {
        log('Shipment cleared from storage');
        resolve(true);
      });
    });
  }
};

/**
 * Create canonical shipment object
 */
function createShipmentObject(data) {
  return {
    source: 'depop',
    capturedAt: Date.now(),
    orderId: data.orderId || null,
    buyer: {
      fullName: normalizeText(data.buyerName) || null,
      phone: normalizeText(data.phone) || null,
      email: normalizeText(data.email) || null
    },
    address: {
      line1: normalizeText(data.line1) || '',
      line2: normalizeText(data.line2) || null,
      city: normalizeText(data.city) || '',
      state: normalizeText(data.state) || null,
      postalCode: normalizeText(data.postalCode) || '',
      country: normalizeText(data.country) || 'US'
    },
    formatted: '' // Will be set after creation
  };
}
