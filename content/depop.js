// Depop content script - captures shipping address from order pages

(function() {
  'use strict';

  const BUTTON_ID = 'dtp-capture-button';
  
  /* SELECTORS - Updated from real Depop DOM */
  const SELECTORS = {
    // Order page detection
    orderPage: 'address[class*="styles_address"], .order-details, [class*="OrderDetails"]',
    
    // Shipping address section - the <address> element
    shippingSection: 'address[class*="styles_address"], address[class*="address"]',
    
    // Address is in <p> tags inside <address> - we'll parse by position
    addressParagraphs: 'address[class*="styles_address"] p, address[class*="address"] p',
    
    // Fallback: full address block as text
    addressBlock: 'address[class*="styles_address"], address, [class*="shippingAddress"], [class*="shipping-address"]',
    
    // Order ID - look for common patterns
    orderId: '[class*="orderId"], [class*="order-id"], [class*="OrderId"]',
    
    // Good injection points for button
    buttonAnchor: 'address[class*="styles_address"], address[class*="address"]'
  };

  /**
   * Check if we're on an order/receipt page
   */
  function isOrderPage() {
    // Check URL patterns
    const url = window.location.href;
    const orderUrlPatterns = [
      /\/orders\//i,
      /\/receipt\//i,
      /\/purchases\//i,
      /\/sold\//i
    ];
    
    if (orderUrlPatterns.some(pattern => pattern.test(url))) {
      return true;
    }
    
    // Check for order page elements
    return !!document.querySelector(SELECTORS.orderPage);
  }

  /**
   * Find the shipping address section
   */
  function findShippingSection() {
    return document.querySelector(SELECTORS.shippingSection);
  }

  /**
   * Parse address from Depop's <address> element with <p> tags
   * Format: Name, Street, City, State, ZIP, Country (each in separate <p>)
   */
  function parseAddressFromParagraphs(addressEl) {
    const paragraphs = addressEl.querySelectorAll('p');
    const lines = Array.from(paragraphs).map(p => p.textContent.trim()).filter(Boolean);
    
    log('Found address lines:', lines);
    
    if (lines.length < 4) {
      log('Not enough address lines');
      return null;
    }
    
    // Depop format: Name, Street, City, State, ZIP, Country
    // Sometimes line2 may be present, country may be missing
    const result = {
      buyerName: lines[0] || '',
      line1: lines[1] || '',
      line2: '', // Depop doesn't seem to include apt/suite in separate line
      city: '',
      state: '',
      postalCode: '',
      country: 'US'
    };
    
    // Parse remaining lines based on count
    if (lines.length === 5) {
      // Name, Street, City, State, ZIP (no country)
      result.city = lines[2];
      result.state = lines[3];
      result.postalCode = lines[4];
    } else if (lines.length >= 6) {
      // Name, Street, City, State, ZIP, Country
      result.city = lines[2];
      result.state = lines[3];
      result.postalCode = lines[4];
      result.country = lines[5] || 'US';
    } else if (lines.length === 4) {
      // Might be: Name, Street, City+State, ZIP or similar
      // Try to parse city/state from combined line
      const cityStateLine = lines[2];
      const zipMatch = lines[3].match(/(\d{5}(?:-\d{4})?)/);
      if (zipMatch) {
        result.postalCode = zipMatch[1];
      }
      result.city = cityStateLine;
    }
    
    return result;
  }

  /**
   * Parse address from structured fields (fallback)
   */
  function parseStructuredAddress(section) {
    const getData = (selector) => {
      const el = section.querySelector(selector) || document.querySelector(selector);
      return el?.textContent?.trim() || '';
    };

    return {
      buyerName: getData(SELECTORS.buyerName),
      line1: getData(SELECTORS.addressLine1),
      line2: getData(SELECTORS.addressLine2),
      city: getData(SELECTORS.city),
      state: getData(SELECTORS.state),
      postalCode: getData(SELECTORS.postalCode),
      country: getData(SELECTORS.country) || 'US'
    };
  }

  /**
   * Parse address from a text block (fallback)
   * Attempts to extract structured data from free-form address text
   */
  function parseAddressBlock(text) {
    if (!text) return null;
    
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    if (lines.length < 2) return null;

    log('Parsing address block:', lines);

    // US address pattern: City, State ZIP
    const usPattern = /^(.+),\s*([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/i;
    
    // Try to identify the city/state/zip line
    let cityStateZipIndex = -1;
    let match = null;
    
    for (let i = lines.length - 1; i >= 0; i--) {
      match = lines[i].match(usPattern);
      if (match) {
        cityStateZipIndex = i;
        break;
      }
    }

    if (cityStateZipIndex === -1) {
      // Couldn't parse - return raw data
      return {
        buyerName: lines[0] || '',
        line1: lines[1] || '',
        line2: lines.length > 3 ? lines[2] : '',
        city: '',
        state: '',
        postalCode: '',
        country: 'US'
      };
    }

    // Build structured address
    const result = {
      buyerName: lines[0] || '',
      line1: lines[1] || '',
      line2: cityStateZipIndex > 2 ? lines.slice(2, cityStateZipIndex).join(', ') : '',
      city: match[1],
      state: match[2],
      postalCode: match[3],
      country: cityStateZipIndex < lines.length - 1 ? lines[lines.length - 1] : 'US'
    };

    return result;
  }

  /**
   * Extract order ID from page
   */
  function getOrderId() {
    // Try selector first
    const el = document.querySelector(SELECTORS.orderId);
    if (el) return el.textContent.trim();
    
    // Try URL
    const urlMatch = window.location.href.match(/orders?\/([a-zA-Z0-9-]+)/i);
    if (urlMatch) return urlMatch[1];
    
    return null;
  }

  /**
   * Main capture function
   */
  async function captureAddress() {
    log('Capturing address...');
    
    try {
      let addressData = null;
      
      // Try to find <address> element with <p> tags (Depop's current format)
      const addressEl = document.querySelector(SELECTORS.shippingSection);
      if (addressEl) {
        addressData = parseAddressFromParagraphs(addressEl);
        log('Parsed address from paragraphs:', addressData);
      }
      
      // Fallback to structured fields
      if (!addressData?.line1) {
        const section = findShippingSection();
        if (section) {
          addressData = parseStructuredAddress(section);
          log('Parsed structured address:', addressData);
        }
      }
      
      // Fallback to address block text
      if (!addressData?.line1) {
        const blockEl = document.querySelector(SELECTORS.addressBlock);
        if (blockEl) {
          addressData = parseAddressBlock(blockEl.textContent);
          log('Parsed address block:', addressData);
        }
      }

      // Validate we got minimum required data
      if (!addressData?.line1) {
        throw new Error('Could not find shipping address. The page structure may have changed.');
      }

      // Add order ID
      addressData.orderId = getOrderId();

      // Create canonical shipment object
      const shipment = createShipmentObject(addressData);
      shipment.formatted = formatAddressBlock(shipment);

      // Save to storage
      await Storage.saveShipment(shipment);

      // Notify background script to open Pirate Ship
      chrome.runtime.sendMessage({ 
        type: 'SHIPMENT_CAPTURED', 
        data: { orderId: shipment.orderId },
        openPirateShip: true
      });

      showToast('✓ Address captured! Opening Pirate Ship...', 'success');
      log('Address captured successfully:', shipment);
      
      return shipment;

    } catch (error) {
      logError('Failed to capture address:', error);
      showToast(`✗ ${error.message}`, 'error', 5000);
      return null;
    }
  }

  /**
   * Inject the capture button
   */
  function injectButton() {
    // Don't duplicate
    if (document.getElementById(BUTTON_ID)) {
      log('Button already exists');
      return;
    }

    // Find anchor point
    const anchor = findShippingSection() || 
                   document.querySelector(SELECTORS.buttonAnchor) ||
                   document.querySelector(SELECTORS.orderPage);
    
    if (!anchor) {
      log('No anchor point found for button');
      return;
    }

    const button = createButton({
      text: '📋 Capture Address',
      id: BUTTON_ID,
      style: 'primary',
      onClick: captureAddress
    });

    // Insert button
    const container = document.createElement('div');
    container.className = 'dtp-button-container';
    container.appendChild(button);

    // Try to insert after header, otherwise prepend to section
    const header = anchor.querySelector('h1, h2, h3');
    if (header) {
      header.after(container);
    } else {
      anchor.prepend(container);
    }

    log('Capture button injected');
  }

  /**
   * Initialize and watch for SPA navigation
   */
  function init() {
    log('Depop content script loaded');

    // Initial check
    if (isOrderPage()) {
      // Delay slightly for React to render
      setTimeout(injectButton, 500);
    }

    // Watch for SPA navigation
    const observer = new MutationObserver((mutations) => {
      // Debounce rapid mutations
      clearTimeout(observer.timeout);
      observer.timeout = setTimeout(() => {
        if (isOrderPage() && !document.getElementById(BUTTON_ID)) {
          injectButton();
        }
      }, 300);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    // Also listen for URL changes (pushState/popState)
    let lastUrl = location.href;
    new MutationObserver(() => {
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        log('URL changed:', lastUrl);
        if (isOrderPage()) {
          setTimeout(injectButton, 500);
        }
      }
    }).observe(document, { subtree: true, childList: true });
  }

  // Start
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
