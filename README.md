# Stash Ninja for Scalpel

A [Scalpel](https://github.com/scalpelpoe/scalpel) plugin for Path of Exile 2 that puts poe.ninja prices on what is on screen, and the tiers on what the Well of Souls offers. **One hotkey** (Ctrl+R by default), and the plugin finds out which window is open:

| Window | What it shows |
| --- | --- |
| [Stash tab and inventory](#stash-and-inventory) | a price on every currency-exchange item, and the totals |
| [Ritual window](#ritual-window) ("Favours") | a price on every reward, uniques included, and a list by value |
| [Runeshape Combinations](#runeshape-combinations) | a price beside every reward of the list |
| [Currency Exchange](#currency-exchange), picking an item | what each item sells for in another currency, and the best flips |
| [Well of Souls](#well-of-souls), choosing a modifier | the tier of each choice and what it can roll |

![The Ritual window with every reward priced, and the box that lists them](docs/example-ritual.v3.webp)

The prices appear as they are found. Until all of them are there, an arrow turns in the box, and a line at the top of the screen says what the plugin is doing. Press the hotkey again, Esc, or click anywhere in the game to hide the prices. Everything is drawn in the theme picked in Scalpel.

Is the box in the way? **Drag it by its top** once all prices are there. Near the edge of a panel or of the game window it snaps into place. Each window remembers where you put it; **Reset places** in the plugin's tab puts them all back.

It replaces [Ritual Ninja](https://github.com/portlek/scalpel-ritual-ninja) and [Rune Price Checker](https://github.com/portlek/scalpel-expedition): remove or disable those two. Their settings are not taken over.

## Stash and inventory

It works in **any tab type**: normal and quad tabs as well as special (affinity) tabs, so an Abyss or Breach item in a plain tab is priced too, like in Exile UI's [Stash-Ninja](https://github.com/Lailloken/Exile-UI/wiki/Stash%E2%80%90Ninja). An open **inventory** is priced as well, with a total of its own, including the 20 extra slots of a Titan's Colossal Capacity.

![The runes tab and the inventory, each with its own total; a hovered row outlines its item](docs/example-inventory.v3.webp)

![A normal tab](docs/example-regular.v4.webp)

<details>
<summary>More tabs: currency and essences</summary>

![The currency tab](docs/example-currency.v2.webp)

![The essence tab](docs/example-essence.v4.webp)

</details>

- Each label is the **total** for the stack: the stack size times the price of one item. Stacks worth a divine or more are **gold**.
- **Blue labels with ≥** are lower bounds: uncut gems share one icon across levels (and a few runes share one icon), so such a stack is valued at the cheapest item it can be. Greater and Perfect orbs share their base orb's icon too, but the tier mark in the cell's corner (II, III) tells them apart.
- The box beside the stash has the tab total and the most valuable items in it, each item's stacks added up, and the same for the inventory below it. With only the inventory open, the box is beside that. At its top are the league the prices are for (the league selected in Scalpel) and what a divine is worth. **Hover a row** to outline that item's slots in the stash.
- **?** marks items that are not traded on the currency exchange (gear, uniques...), that poe.ninja does not list, or that the plugin cannot tell apart with confidence; **–** marks recognised ones without a price. **Mark items without a price** turns both off.

Every item poe.ninja tracks on PoE2's currency exchange: currency, fragments, Abyss, uncut and lineage gems, essences, soul cores, idols, runes, Verisium, Ritual, Expedition, Delirium and Breach items, the same categories Scalpel's Price Check uses. Other exchange items (Forgemarks, Wombgifts...) are recognised too and marked "–" when Scalpel's price data has no price for them.

## Ritual window

![The rewards to choose from and the deferred ones, each with a total](docs/example-ritual-deferred.v2.webp)

- **The box** lists the rewards you can still choose, most valuable first, and below them the ones you already **deferred**, each with a total. Equal rewards are added up. **Hover a row** to outline its rewards in the window.
- **Greyed-out rewards**, which cost more tribute than you have, are priced too: those are the ones to think of deferring.
- **Uniques** are priced on their plain base, not the Runemastered or Runeforged one, for an ordinary roll: a very good or bad one can be worth more or less.
- **Blue** labels are a range: the picture fits several items with different prices. Items poe.ninja has no price for are left out of it.
- `–` is a reward without a price on poe.ninja, `?` one that was not recognised (rares and other gear).

The game can apply your **item filter** to the Ritual window. Rewards the filter hides are then greyed out, and without their colours some cannot be told apart. When the option is on, the plugin says so in its tab and in the overlay. PoE2 has no button for it: close the game, then set this in `Documents\My Games\Path of Exile 2\poe2_production_Config.ini`, under `[UI]`:

```ini
apply_item_filter_to_ritual=false
```

On Linux, Scalpel does not find the game's config file inside the Proton prefix, so the plugin cannot check the option there.

## Runeshape Combinations

![The list with the price of every reward](docs/example-runeshape.v1.webp)

- Each label is the **total** for the row: the stack size ("6x") times the price of one item. The smaller number after it is the price of one item.
- The league the prices are for is written above the first label.
- The most valuable reward is **green**. A reward poe.ninja does not track, or one the plugin could not read, shows **???** in orange.

## Currency Exchange

![The list of essences with the difference between the markets of each, and the best flips](docs/example-exchange.v3.webp)

With the list of items open (**I Want** or **I Have**), any category or search:

- Many items are cheaper in one currency than in another. `277 ex → 1.31 div` and `+67%` on a tile mean: buy the item for 277 exalted, sell it for 1.31 divine, and you have 67% more than you paid.
- The box lists the **best flips** on screen: what to **buy for** and **sell for**, the profit in percent and per item, and the **volume**: the divines per hour (`div/h`) that go through the slower of the two markets. First comes what could bring in the most in an hour (profit times volume); **click Profit or Volume** to sort by it, and once more to go back. **Hover a row** to outline the item.
- Items without two busy markets (5 divines an hour) show just their price: a few odd trades make the rates there.
- Scrolled or changed the category? Press the hotkey twice to read it again.

The rates are poe.ninja's **averages of past trades, not live offers**, which the game does not publish. An order at these rates can wait a long time: for a lot of items far more buyers than sellers queue in the exalted market, and what is on offer right now costs more. Check the ratio in game before you buy. The exchange's gold fee is not included.

## Well of Souls

Reveal the three choices, **point at the item above them** and press the hotkey:

![The three choices for a Molten Shortsword, each with its tier, its roll and the range of that tier; above them the item, its kind and that they are suffixes](docs/example-souls.v1.webp)

- **At the top:** the item, whether the choices are **prefixes or suffixes** (all three always are the same; not said for most uniques), and the kind of item.
- **Beside each choice:** its tier for that item, gold for T1, and the roll as the plugin read it: check that before you confirm. `T1/T2` means that either fits.
- **Below it:** what the tier can roll, such as `7–15`, or `min 36–49 · max 54–74` for added damage. A modifier only the Abyss gives has one tier, T1: there the range tells how good the roll is.

For the uniques the Well takes (Heart of the Well, Grip of Kulemak, The Unborn Lich, The Watcher in the Dark, Undying Hate) the label is the roll against the highest one, as `7/8`; `Fixed` has no roll.

**Does the tooltip cover a choice?** The plugin reads the item and asks you to move the cursor off it; the labels come by themselves then. It remembers the item for 90 seconds: read again without its tooltip, the title says `Saved · Molten Shortsword`. An item that cannot have the three choices is not used, but two of the same base look alike, so check the title.

**Not pointing at the item?** Then the tiers are those of every kind of item that can have all three choices. Often that is just one, as the quarterstaff here. Where kinds have other ranges, they are named: `T1 7–15 (One-Handed Sword)`.

![The choices for a quarterstaff read without its tooltip, with the labels dragged to the left of the Well](docs/example-souls-dragged.v1.webp)

**Labels in the way?** Drag them by the top one, all together. Near either side of the Well they snap back beside the choices, as on the left here.

The plugin reads the screen only: it does not copy the item, and it never picks a choice.

This part comes from [Well of Souls for Scalpel](https://github.com/sengokudaikon/scalpel-well-of-souls) by sengokudaikon.

## Settings

Everything is in the plugin's **Stash Ninja** tab in Scalpel:

<details>
<summary>The tab</summary>

![The Stash Ninja tab in Scalpel](docs/settings.v2.webp)

</details>

- **Hotkey:** Ctrl+R, unless you already use that key in Scalpel: then click the field and press another one (the same binding as **Toggle Stash Ninja** in Settings → Macros).
- **Currency:** Exalted Orb, Chaos Orb, Divine Orb, or **Auto** (the default): divines from one divine up, exalted orbs below. On the Runeshape Combinations list, Auto shows each reward in the currency it trades in most on poe.ninja's exchange.
- **Hide the prices when clicking in game** (on by default), in every window: turn it off to keep them up while you move items. Scalpel takes this setting when it starts, so restart Scalpel after changing it.
- **Reset places:** puts the boxes you dragged back where they were.
- **Stash and inventory:** hide stacks worth less than a number of exalted orbs, price the inventory too, show the totals, mark items without a price.
- **Runeshape Combinations:** show the price of one item, highlight the most valuable reward.
- **Last reading** (developer mode only): what the last run found and matched, and the window as the plugin captured it, with **Copy** and **Save** to attach it to a bug report. With HDR and similar settings the capture can look unlike a screenshot.

Other changes apply the next time you open the overlay.

<sub>The Runeshape Combinations picture is from the game. Those of the Well of Souls are game screenshots with the labels drawn by the plugin itself, in place of older ones; the first is put together from two. The other windows are game screenshots with the prices drawn by the plugin, as of 28 December 2026 in Conquerors of Wraeclast. What lies outside a cropped screenshot is black.</sub>

## Install

Until it is listed in Scalpel's registry, sideload it:

1. Download `plugin.js` and `manifest.json` from [Releases](https://github.com/scalpelpoe/scalpel-stash-ninja/releases).
2. In Scalpel: Settings → Developer → Developer mode → **Load unpacked plugin...**, and pick the folder with both files.
3. Open a window the plugin knows and press Ctrl+R. If nothing happens, see the hotkey in the **Stash Ninja** tab.

To build it yourself: `npm install`, then `npm run build` (writes `dist/plugin.js` and `dist/manifest.json`).

Needs Scalpel 1.1.0 or newer on Windows. The game must run windowed or windowed fullscreen.

## How it works

Pressing the hotkey takes pictures of the game window. It sends nothing to the game: no key presses, no mouse movement, no item copying.

**Which window** is open is told from the picture alone (`src/find-window.ts`): the lines of the Ritual window's grid, the item background of a stash, the parchment plates of the runes list, the framed tiles of the Currency Exchange.

**Stash and inventory** (`src/stash/`)

1. **Finding items.** PoE paints a flat navy background behind every item in a stash, whatever the tab type, and nowhere else in the stash panel. The navy areas are the items. Cells whose icon splits the navy into pieces are put back together on the tab's grid. The inventory's grid is always in the same place; the lines between its cells tell whether it is open, and where a Titan's extra slots are.
2. **Recognising them.** Each cell is shrunk to a 16×16 colour signature and compared with the signatures of every exchange item's icon (`src/data/icons.json`). A match must be close and clearly better than the runner-up. Runes, soul cores and essences of one family share most of their picture, so for those the cell is also compared on just the pixels where the two closest icons differ (a rune's glyph, an essence's tint). Greater and Perfect orbs share their base orb's icon: the bars of the tier mark in the bottom-right corner (II, III) pick the tier.
3. **Stack sizes.** The white, outlined digits in the cell's corner are cut out from the icon and compared with the game's digits (`src/data/digits.json`), or read with [tesseract.js](https://github.com/naptha/tesseract.js) where that is unclear.

**Ritual window** (`src/ritual/`): the window is captured until two frames show the same, since a frame can be half updated. The game fills the grid column by column, so the first cell not taken yet is the top left of a reward. Each reward is compared with the icons of every exchange item and unique of a size that fits there; greyed-out ones by their shapes. Deferred ones carry an emblem in their bottom right corner.

**Runeshape Combinations** (`src/runes/`): the rows are found by colour, light plates on the darker page, which works at any window size or UI scale. tesseract.js reads each row's text; names are matched to poe.ninja's list with a small tolerance for slips (item levels must match exactly).

**Currency Exchange** (`src/exchange/`): the tiles are found by their thin light frames, and tesseract.js reads the names. The rates per currency are the ones behind Scalpel's Price Check, looked up item by item and kept for 10 minutes.

**Well of Souls** (`src/souls/`): the choices are three evenly spaced lines of greenish letters on a dark panel. tesseract.js reads them and, while the cursor is on the item, its tooltip. The modifiers, tiers and rolls of each base are in `src/data/well-mods.json`, those of the uniques in `src/data/well-uniques.json`.

**HDR and other colours** (`src/core/tone.ts`): with HDR on, the capture shows everything several times too bright and clips the rest to white. There is nothing to set for it: the plugin finds how much brighter the picture is and takes that back, in every window. Darker and washed-out pictures work too. What it found is kept and tried first the next time, which makes the reading of a stash faster. What stays unclear gets no price rather than a wrong one.

**Prices** come from the poe.ninja snapshot Scalpel already keeps for Price Check, for the league selected in Scalpel. The labels are drawn on Scalpel's click-through annotation overlay.

PoE2 has no stash API for third-party tools (GGG's account stash endpoints are PoE1 only), which is why the stash is read from the screen.

The first run downloads the OCR engine and English data (a few MB) from jsDelivr; they are cached after that. Screenshots never leave your machine.

## Something not recognised?

**On Windows, first check "Automatically manage color for apps"** (Windows Settings → System → Display, under "Color management") and turn it **off**. With it on, the plugin may not detect any items, as reported in [#4](https://github.com/scalpelpoe/scalpel-stash-ninja/issues/4).

If that does not help, please [open an issue](https://github.com/scalpelpoe/scalpel-stash-ninja/issues/new?template=not-recognised.yml): the form asks for the picture and the text of **Last reading** in the plugin's tab. To get them, turn on developer mode in Scalpel's settings and press the hotkey again; then press **Copy** or **Save** for the picture, and select the text to copy it. A screenshot can look right where the capture does not. The text includes the game's display settings (resolution, HDR, brightness, upscaling) from its config file, and nothing else of that file.

## Development

```bash
npm install
npm test                 # logic tests + end-to-end runs on the testdata/ screenshots
npm run typecheck
npm run icons            # rebuild src/data/icons.json from the trade site and poe.ninja (Node 23.6+)
npm run well             # rebuild src/data/well-*.json from Scalpel's mod data and RePoE
npm run digits           # rebuild src/data/digits.json from the stash screenshots
npm run install:scalpel  # build and copy into Scalpel's plugins folder, then restart Scalpel
```

| Folder | What is in it |
| --- | --- |
| `src/core/` | what all windows share: capture, colours, icons and digits, OCR, prices, the box and labels, the hotkey |
| `src/stash/`, `src/ritual/`, `src/runes/`, `src/exchange/`, `src/souls/` | one window each: finding, reading and labelling it |
| `src/panel/` | the plugin's tab in Scalpel |
| `test/`, `testdata/` | the same folders again |

`npm test` writes the screenshots with the labels drawn on them, and a log per image, to `test-output/`. `testdata/prices.json` is a saved poe.ninja snapshot in Scalpel's price format. `SHIFTS` in `test/support.ts` lists the colour changes every window is tested with.

Re-run `npm run icons` when a league adds items: it reads every softcore league poe.ninja lists and the trade site's exchange items. The few items the game draws unlike either picture are in `scripts/pictures/`.

## License

MIT. `src/souls/`, `scripts/well/` and `src/data/well-*.json` are based on [Well of Souls for Scalpel](https://github.com/sengokudaikon/scalpel-well-of-souls), © 2027 sengokudaikon, MIT ([license](src/souls/LICENSE)).
