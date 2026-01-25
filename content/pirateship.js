// Pirate Ship content script - fills recipient address form

(function() {
  'use strict';

  const BUTTON_ID = 'dtp-fill-button';
  
  const SELECTORS = {
    // Shipment page detection - single ship page
    shipmentPage: '[name="pasteAddress.address"], button[aria-label="Show paste textfield"], form',
    
    // Paste address button (click to reveal textarea)
    pasteAddressButton: 'button[aria-label="Show paste textfield"]',
    
    // Paste address textarea (after clicking button)
    pasteAddressTextarea: 'textarea[name="pasteAddress.address"]',
    
    // Package type dropdown
    packageType: 'select[name*="packageType"], select[name*="PackageType"], select[name*="package"]',
    
    // Button anchor - look for the paste address button area
    formHeader: 'button[aria-label="Show paste textfield"], form, main'
  };

  /**
   * Check if we're on a shipment creation page
   */
  function isShipmentPage() {
    const url = window.location.href;
    // Match https://ship.pirateship.com/ship/single or similar
    if (/ship\.pirateship\.com\/ship/i.test(url)) {
      return true;
    }
    return !!document.querySelector(SELECTORS.pasteAddressButton) || 
           !!document.querySelector(SELECTORS.pasteAddressTextarea);
  }

  /**
   * Find the paste address button or textarea area
   */
  function findPasteAddressArea() {
    return document.querySelector(SELECTORS.pasteAddressButton) || 
           document.querySelector(SELECTORS.pasteAddressTextarea);
  }

  /**
   * Fill the recipient form using paste address textarea
   */
  async function fillForm() {
    log('Filling form via paste address...');

    try {
      const shipment = await Storage.getShipment();
      
      if (!shipment) {
        showToast('No address captured. Go to a Depop order first.', 'error');
        return false;
      }

      log('Loaded shipment:', shipment);

      // Format address for pasting
      const formattedAddress = formatAddressBlock(shipment);
      log('Formatted address:', formattedAddress);

      // First, check if textarea is already visible
      let textarea = document.querySelector(SELECTORS.pasteAddressTextarea);
      
      // If not, click the paste address button to reveal it
      if (!textarea) {
        const pasteButton = document.querySelector(SELECTORS.pasteAddressButton);
        if (pasteButton) {
          log('Clicking paste address button...');
          pasteButton.click();
          
          // Wait for textarea to appear
          await new Promise(resolve => setTimeout(resolve, 300));
          textarea = document.querySelector(SELECTORS.pasteAddressTextarea);
        }
      }

      if (!textarea) {
        throw new Error('Could not find paste address textarea. The page structure may have changed.');
      }

      // Set the textarea value
      setInputValue(textarea, formattedAddress);

      // Auto-select envelope for package type
      selectEnvelopePackaging();

      showToast('✓ Address pasted. Please verify before purchasing!', 'success', 5000);
      log('Address pasted successfully');
      
      return true;

    } catch (error) {
      logError('Failed to fill form:', error);
      showToast(`✗ ${error.message}`, 'error', 5000);
      return false;
    }
  }

  /**
   * Auto-select envelope/soft pack packaging type
   */
  function selectEnvelopePackaging() {
    const select = document.querySelector(SELECTORS.packageType);
    if (!select) {
      log('Package type dropdown not found');
      return;
    }

    // Try to select SoftEnvelope option
    const options = Array.from(select.options);
    const envelopeOption = options.find(opt => 
      opt.value === 'SoftEnvelope' || 
      opt.value.toLowerCase().includes('envelope') ||
      opt.text.toLowerCase().includes('envelope')
    );

    if (envelopeOption) {
      select.value = envelopeOption.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      log('Selected envelope packaging:', envelopeOption.value);
    } else {
      log('Envelope option not found in dropdown');
    }
  }

  /**
   * Update button state based on stored shipment
   */
  async function updateButtonState(button) {
    const shipment = await Storage.getShipment();
    button.disabled = !shipment;
    button.title = shipment 
      ? `Fill from: ${shipment.buyer?.fullName || 'Captured address'}`
      : 'No address captured';
  }

  /**
   * Inject the fill button
   */
  async function injectButton() {
    // Don't duplicate
    if (document.getElementById(BUTTON_ID)) {
      log('Button already exists');
      return;
    }

    // Find anchor point - near the paste address button
    const anchor = findPasteAddressArea();
    
    if (!anchor) {
      log('No anchor point found for button');
      return;
    }

    const button = createButton({
      text: '📦 Fill from Depop',
      id: BUTTON_ID,
      style: 'primary',
      onClick: fillForm
    });

    // Set initial state
    await updateButtonState(button);

    // Listen for storage changes to update button state
    chrome.storage.onChanged.addListener((changes) => {
      if (changes.lastCapturedShipment) {
        updateButtonState(button);
      }
    });

    // Insert button
    const container = document.createElement('div');
    container.className = 'dtp-button-container';
    container.appendChild(button);

    // Insert after the paste address button if found
    const pasteButton = document.querySelector(SELECTORS.pasteAddressButton);
    if (pasteButton) {
      pasteButton.parentElement.appendChild(container);
    } else {
      anchor.parentElement?.insertBefore(container, anchor);
    }

    log('Fill button injected');
  }

  /**
   * Initialize and watch for SPA navigation
   */
  function init() {
    log('Pirate Ship content script loaded');

    // Check if we should auto-fill (just navigated from Depop)
    async function checkAndAutoFill() {
      const shipment = await Storage.getShipment();
      if (shipment && isShipmentPage()) {
        // Small delay to let the form render
        setTimeout(async () => {
          log('Auto-filling from stored shipment...');
          await fillForm();
        }, 1000);
      }
    }

    // Initial check
    if (isShipmentPage()) {
      setTimeout(() => {
        injectButton();
        checkAndAutoFill();
      }, 500);
    }

    // Watch for SPA navigation
    const observer = new MutationObserver((mutations) => {
      clearTimeout(observer.timeout);
      observer.timeout = setTimeout(() => {
        if (isShipmentPage() && !document.getElementById(BUTTON_ID)) {
          injectButton();
        }
      }, 300);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    // URL change detection
    let lastUrl = location.href;
    new MutationObserver(() => {
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        log('URL changed:', lastUrl);
        if (isShipmentPage()) {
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
