# globalizer-globe

An interactive 3D globe you design in [Globalizer Studio](https://globes-svg.vercel.app) and drop into any site. Drag to rotate, hover for country names, click to highlight. Arcs, pulsing markers and scans keep running.

Design the look in the Studio, open **Export → Embed**, and copy the snippet for your setup.

## Script tag (any website)

```html
<script src="https://cdn.jsdelivr.net/npm/globalizer-globe@0/dist/globalizer.js"></script>

<globalizer-globe config="PASTE_FROM_STUDIO"></globalizer-globe>
```

The globe fills the width of its container and stays square. Size it with CSS like any block element:

```css
globalizer-globe { max-width: 640px; margin: 0 auto; }
```

## React

```bash
npm install globalizer-globe
```

```tsx
import { GlobalizerGlobe } from "globalizer-globe/react";

export function Hero() {
  return (
    <GlobalizerGlobe
      config="PASTE_FROM_STUDIO"
      onCountryClick={(country) => console.log(country.name, country.iso)}
    />
  );
}
```

`config` takes the code from the Studio, a whole embed link, or the preset JSON you download from the Studio's Presets section.

## Options

| Attribute / prop | Default | What it does |
| --- | --- | --- |
| `config` | default globe | The look from the Studio |
| `drag` | on | Drag to rotate. Set `drag="false"` to turn it off and let touch scrolling pass through |
| `zoom` | off | Scroll and pinch to zoom. Off by default so it doesn't block page scrolling |
| `labels` | on | Hover label with the country or city name |
| `pick` | on | Click a country to highlight it; click again to clear |
| `credit` | on | Small "Made with Globalizer" link with the logo. `credit="false"` hides it |
| `data-base` / `dataBase` | jsDelivr | Where the map files load from, if you host them yourself |

React only: `className`, `style`, `tooltipClassName`, `tooltipStyle`, `renderTooltip`, `fallback`.

## Events

| Web component event | React prop | Detail |
| --- | --- | --- |
| `ready` | `onReady` | The globe is drawn and methods work |
| `countryhover` | `onCountryHover` | `{ country: { name, iso, lat, lng } \| null }` |
| `markerhover` | `onMarkerHover` | `{ marker: { name } \| null }` |
| `countryclick` | `onCountryClick` | `{ country: { name, iso, lat, lng } }` |

```js
document.querySelector("globalizer-globe").addEventListener("countryclick", (e) => {
  console.log(e.detail.country.iso); // "PH"
});
```

## Methods

On the element, or on a React `ref`:

```js
globe.highlight("PH");            // name or ISO code; null clears
globe.flyTo(51.5, -0.12);         // latitude, longitude
globe.setConfig({ palette: { land: "#ff6a3d" }, motion: { autoRotate: 0.6 } });
globe.getConfig();                // the current look as preset JSON
globe.reset();
globe.pause();
globe.play();
```

## Styling the label

```css
globalizer-globe {
  --globalizer-tooltip-bg: #111;
  --globalizer-tooltip-fg: #fff;
}
globalizer-globe::part(tooltip) { border-radius: 999px; }
globalizer-globe::part(credit) { display: none; }
```

## Good to know

- It draws with WebGL. Browsers without it show a short message instead of a blank box.
- Animation stops when the visitor asks for reduced motion, and drawing pauses while the globe is scrolled offscreen.
- Browsers allow about 16 WebGL canvases per page, so keep it to a few globes per page.
- The first load is about 230 KB of code and 236 KB of map data (gzipped). Both are cached after that.

## Licenses

The code is MIT. Map and country data have their own terms; see [DATA-LICENSE.md](./DATA-LICENSE.md).
