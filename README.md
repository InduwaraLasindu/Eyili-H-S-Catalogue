# Eyili H&S Product Catalogue

A static catalogue for phones, tablets, and desktops. Each record corresponds to one original image in [Images](Images/), including images that present overlapping products. Prices are the amounts printed on the artwork in Sri Lankan rupees. The catalogue marks brands that could not be identified and lists both prices when the artwork shows two variants.

## Run locally

From the repository root, run `python3 -m http.server 8000 --directory docs` and open `http://localhost:8000`.

## Publish on GitHub Pages

The deployment workflow publishes the `docs/` folder when the repository's **Settings → Pages → Source** is **GitHub Actions**. For branch publishing, select **Deploy from a branch**, **main**, and **/docs**. The site uses relative paths so it can run under the GitHub project URL.

## Edit the catalogue

- Change products, prices, colors, materials, and highlights in [docs/catalogue.json](docs/catalogue.json). Keep each product ID stable so saved items and shared links continue to work.
- Add a WebP thumbnail named after each new product ID in [docs/assets](docs/assets/). Keep its original poster in `Images/`, record that path in the product's `source`, and update `originalBase` in [docs/catalogue.config.js](docs/catalogue.config.js) to a commit that includes the poster.
- Adjust category labels, featured product order, price presets, feature filters, and synonym groups in [docs/catalogue.config.js](docs/catalogue.config.js). Update the featured links in [docs/index.html](docs/index.html) if the two hero products change.
- Adjust colors, typography, and spacing in [docs/styles.css](docs/styles.css).

Search runs entirely in the browser. Saved products, the comparison list, and display preferences are stored in that browser. Voice search uses the browser's Speech Recognition API, so availability and supported languages depend on the device and browser.
