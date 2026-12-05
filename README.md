# Eyili Home and Style Product Catalogue

A static catalogue for phones, tablets, and desktops. Each record corresponds to one original image in [Images](Images/), including images that present overlapping products. Prices are the amounts printed on the artwork in Sri Lankan rupees. The catalogue marks brands that could not be identified and lists both prices when the artwork shows two variants.

[Open the catalogue](https://induwaralasindu.github.io/Eyili-H-S-Catalogue/)

## Catalogue tools

Use **Tools** beside the product results for advanced search, filters, collections, accessibility, voice options, exports, and offline browsing. See the [120-feature plan and verification guide](FEATURES.md). The theme control cycles through Light, Dark, and AMOLED Black. **Catalogue settings** also offers System appearance. Use the QR button in the header to scan, download, or copy the link to the public catalogue.

The header’s screensaver button opens the exhibition display, with one product at a time, a colour backdrop sampled from the artwork, and QR codes for the catalogue and Facebook. Slides change every five seconds. The clock shows Colombo time with seconds and AM/PM. The BMICH forecast is checked every ten seconds while the display is visible and fetched according to the provider’s cache lifetime. [MET Norway](https://api.met.no/) provides the forecast under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The display rounds temperatures and simplifies condition icons.

The screensaver starts after five idle minutes by default. Change the delay or turn off automatic start in **Catalogue settings**. Press **Esc** or select the **×** to return to browsing.

Open the same catalogue release on each display to share the product order and five-second transitions. Each screensaver calibrates its clock against [TimeAPI](https://timeapi.io/) and joins the current slide, including after returning from a hidden tab. If the time service is slow or unavailable, the display can estimate the time from the catalogue host. Without a network reading it uses its device clock. Exact visible timing depends on the network, the browser, and the screen refresh rate.

Voice search combines recognized phrases, ranks alternative transcripts against the catalogue, and handles spoken prices and measurements. For example, “cattle under two thousand rupees” can return kettles below Rs. 2,000. Partial transcripts are offered for review. The Voice panel allows reviewing results and disabling sound-alike correction.

## Run locally

From the repository root, run `python3 -m http.server 8000` and open `http://localhost:8000`.

## Publish on GitHub Pages

The repository publishes from **main** and **/ (root)** under **Settings → Pages → Deploy from a branch**. GitHub Pages rebuilds the catalogue when changes reach `main`. The Pages configuration excludes the original source folder from the deployment. The full-size artwork links open the source images directly from GitHub.

## Edit the catalogue

- Change products, prices, colors, materials, and highlights in [catalogue.json](catalogue.json). Keep each product ID stable so saved items and shared links continue to work.
- Add a WebP thumbnail named after each new product ID in [assets](assets/). Keep its original poster in `Images/`, record that path in the product's `source`, and update `originalBase` in [catalogue.config.js](catalogue.config.js) to a commit that includes the poster.
- Adjust category labels, featured product order, price presets, feature filters, and synonym groups in [catalogue.config.js](catalogue.config.js). Update the two featured product links in [index.html](index.html) when changing the hero products.
- Adjust colors, typography, and spacing in [styles.css](styles.css).

Search runs entirely in the browser. Saved products, the comparison list, and display preferences are stored in that browser. Voice search uses the browser's Speech Recognition API, so availability and supported languages depend on the device and browser.

The offline service worker caches catalogue files after a successful first visit. The Data panel shows cached images and can save or clear thumbnails. Production installation and offline caching require HTTPS in a supported browser. The original artwork links point to GitHub.
