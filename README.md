# Depop to Pirate Ship Browser Extension

A Chrome/Edge browser extension that helps copy shipping addresses from Depop order pages to Pirate Ship's recipient form.

## Features

- **Capture Address**: Click a button on Depop order pages to capture the shipping address
- **Fill Form**: Click a button on Pirate Ship to auto-fill the recipient address form
- **Popup UI**: View, copy, or clear captured addresses
- **SPA Support**: Works with single-page app navigation on both sites

## Installation (Development)

1. Clone or download this repository
2. Open your browser's extension management page:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
3. Enable **Developer Mode** (toggle in top-right)
4. Click **Load unpacked**
5. Select the `depoptopirateship` folder (containing `manifest.json`)

## Usage

### Capturing an Address (Depop)

1. Log in to Depop and navigate to an order/receipt page
2. Look for the **📋 Capture Address** button near the shipping address
3. Click the button to save the address locally

### Filling the Form (Pirate Ship)

1. Log in to Pirate Ship and start creating a shipment
2. Look for the **📦 Fill from Depop** button near the recipient form
3. Click the button to auto-fill the address fields
4. **Always verify the address before purchasing a label!**

### Popup

Click the extension icon in your browser toolbar to:
- View the currently captured address
- Copy the address to clipboard
- Clear the stored address

## Project Structure

```
depoptopirateship/
├── manifest.json          # Extension manifest (MV3)
├── background.js          # Service worker
├── content/
│   ├── shared.js         # Shared utilities
│   ├── depop.js          # Depop content script
│   ├── pirateship.js     # Pirate Ship content script
│   └── styles.css        # Injected styles
├── ui/
│   ├── popup.html        # Popup UI
│   ├── popup.js          # Popup logic
│   └── popup.css         # Popup styles
├── assets/
│   └── icon*.png         # Extension icons
└── tools/
    └── explore-*.js      # Playwright exploration scripts
```

## Development

### Updating Selectors

The content scripts use CSS selectors to find address elements. If the sites update their HTML structure:

1. Use the Playwright exploration scripts in `tools/` to inspect the DOM
2. Update the `SELECTORS` object in `content/depop.js` or `content/pirateship.js`
3. Reload the extension

### Debugging

- **Content scripts**: Open DevTools on the target page, check Console for `[DepopToPirate]` logs
- **Background script**: Go to extension management, click "Service Worker" link
- **Popup**: Right-click the extension icon → "Inspect popup"

## Permissions

- `storage`: Store captured addresses locally
- `activeTab`: Access current tab when user interacts
- Host permissions for `depop.com` and `pirateship.com`

## Privacy

- All data is stored locally in your browser
- No data is sent to external servers
- Addresses are only captured when you click the button

## Limitations

- Desktop browsers only (Chrome, Edge)
- Requires manual login to both sites
- Does not auto-submit or auto-purchase labels
- Selectors may need updates if sites change their HTML

## License

MIT
