# Stash Ninja for Scalpel

A [Scalpel](https://github.com/scalpelpoe/scalpel) plugin for Path of Exile 2 that puts a poe.ninja price on every currency-exchange item in an open stash tab, with the tab's total beside the stash, like Exile UI's [Stash-Ninja](https://github.com/Lailloken/Exile-UI/wiki/Stash%E2%80%90Ninja).

It works in **any tab type**: normal and quad tabs as well as special (affinity) tabs, so an Abyss or Breach item in a plain tab is priced too. An open **inventory** is priced as well, with a total of its own, including the 20 extra slots of a Titan's Colossal Capacity.

Open a stash tab, your inventory or both, and press the hotkey:

![A normal tab, the Verisium row hovered](docs/example-regular.v2.webp)

![The currency tab and the inventory, each with its own total](docs/example-inventory.v1.webp)

![The essence tab](docs/example-essence.v2.webp)

![The runes tab](docs/example-runes.v1.webp)

<sub>The inventory picture is from the game; the others are drawn by the plugin's own code on test screenshots, with a saved Runes of Aldur price snapshot.</sub>

- Each label is the **total** for the stack: the stack size times the price of one item. Stacks worth a divine or more are **gold**.
- **Blue labels with ≥** are lower bounds: uncut gems share one icon across levels (and a few runes share one icon), so such a stack is valued at the cheapest item it can be. Greater and Perfect orbs share their base orb's icon too, but the tier mark in the cell's corner (II, III) tells them apart.
- The box beside the stash has the tab total and the most valuable items in it, each item's stacks added up, and the same for the inventory below it. With only the inventory open, the box is beside that. The league the prices are for (the league selected in Scalpel) is at its top. **Hover a row** to outline that item's slots in the stash.
- Items that are not traded on the currency exchange (gear, uniques...), that poe.ninja does not list, or that the plugin cannot tell apart with confidence get no label. Turn on **Mark items without a price** to see them with a ?.

Press the hotkey again (or Esc) to hide the prices.

## What gets priced

Every item poe.ninja tracks on PoE2's currency exchange: currency, fragments, Abyss, uncut and lineage gems, essences, soul cores, idols, runes, Verisium, Ritual, Expedition, Delirium and Breach items, the same categories Scalpel's Price Check uses. Other exchange items (Forgemarks, Wombgifts...) are recognised too and marked "–" when Scalpel's price data has no price for them.

## Settings

Everything is in the plugin's **Stash Ninja** tab in Scalpel:

- **Hotkey:** click the field and press a key to bind the overlay (the same binding as **Toggle Stash Ninja** in Settings → Macros).
- **Currency:** Exalted Orb, Chaos Orb, Divine Orb, or **Auto** (the default): divines for stacks worth a divine or more, exalted orbs for the rest.
- **Hide stacks worth less than** a number of exalted orbs, to keep the labels to what matters.
- **Price the inventory too**, **Show the totals** and **Mark items without a price** can be turned on or off.
- **Last reading** (developer mode only): what the last run found and matched, and the stash and inventory as the plugin captured them, with **Copy** and **Save** to attach it to a bug report. With HDR and similar settings the capture can look unlike a screenshot.

Changes apply the next time you open the overlay.

## Install

Until it is listed in Scalpel's registry, sideload it:

1. Download `plugin.js` and `manifest.json` from [Releases](https://github.com/portlek/scalpel-stash-ninja/releases).
2. In Scalpel: Settings → Developer → Developer mode → **Load unpacked plugin...**, and pick the folder with both files.
3. Open the **Stash Ninja** tab and set a hotkey.

To build it yourself: `npm install`, then `npm run build` (writes `dist/plugin.js` and `dist/manifest.json`).

Needs Scalpel 1.0.7 or newer on Windows. The game must run windowed or windowed fullscreen.

## How it works

Pressing the hotkey takes one picture of the game window. It sends nothing to the game: no key presses, no mouse movement, no item copying.

1. **Finding items.** PoE paints a flat navy background behind every item in a stash, whatever the tab type, and nowhere else in the stash panel. The navy areas are the items. Cells whose icon splits the navy into pieces are put back together on the tab's grid. The inventory's grid is always in the same place; the lines between its cells tell whether it is open, and where a Titan's extra slots are (`src/inventory.ts`).
2. **Recognising them.** Each cell is shrunk to a 16×16 colour signature and compared with the signatures of every exchange item's icon (`src/data/icons.json`, built from poe.ninja's item list). A match must be close and clearly better than the runner-up. Runes, soul cores and essences of one family share most of their picture, so for those the cell is also compared on just the pixels where the two closest icons differ (a rune's glyph, an essence's tint). Otherwise the cell gets no price. With HDR on, the capture shows everything several times too bright and clips the rest to white: how bright is read off the item background, and the icons are brightened and clipped the same way before comparing (`src/hdr.ts`). Greater and Perfect orbs share their base orb's icon: the bars of the tier mark in the bottom-right corner (II, III) pick the tier.
3. **Stack sizes.** The white, outlined digits in the cell's corner are cut out from the icon and read with [tesseract.js](https://github.com/naptha/tesseract.js). A reading is trusted when it has as many digits as there are digit shapes; otherwise each digit is read on its own.
4. **Prices** come from the poe.ninja snapshot Scalpel already keeps for Price Check, for the league selected in Scalpel. The labels are drawn on Scalpel's click-through annotation overlay.

PoE2 has no stash API for third-party tools (GGG's account stash endpoints are PoE1 only), which is why the stash is read from the screen.

The first run downloads the OCR engine and English data (a few MB) from jsDelivr; they are cached after that. Screenshots never leave your machine.

## Development

```bash
npm install
npm test                 # logic tests + end-to-end runs on the testdata/ screenshots
npm run typecheck
npm run icons            # rebuild src/data/icons.json from the trade site and poe.ninja (Node 23.6+)
npm run install:scalpel  # build and copy into %APPDATA%\Scalpel\plugins, then restart Scalpel
```

`npm test` writes the screenshots with the labels drawn on them, and a log per image, to `test-output/`. `testdata/prices.json` is a saved poe.ninja snapshot in Scalpel's price format.

Re-run `npm run icons` when a league adds exchange items: it reads every softcore league poe.ninja lists and the trade site's exchange items, so items of the new league and the old ones are both covered. The icons come from the trade site's static data, the PoE CDN pictures the game draws; poe.ninja's own pictures are a fallback.

## License

MIT
