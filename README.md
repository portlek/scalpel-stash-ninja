# Stash Ninja for Scalpel

A [Scalpel](https://github.com/scalpelpoe/scalpel) plugin for Path of Exile 2 that puts poe.ninja prices on what is on screen. Press **Ctrl+R** and it finds out which window is open:

| Window | What it shows |
| --- | --- |
| [Stash tab and inventory](#stash-and-inventory) | a price on every currency-exchange item, and the totals |
| [Ritual window](#ritual-window) ("Favours") | a price on every reward, uniques included, and a list by value |
| [Runeshape Combinations](#runeshape-combinations) | a price beside every reward of the list |
| [Currency Exchange](#currency-exchange), picking an item | what each item sells for in another currency, and the best flips |
| [Well of Souls](#well-of-souls), choosing a modifier | the tier of each choice and what it can roll |

![The Ritual window with every reward priced, and the box that lists them](docs/example-ritual.v3.webp)

Press the hotkey again, Esc, or click in the game to hide the prices. Drag the box by its top to move it; each window remembers its place. Hover a row in the box to outline its items.

The plugin only reads the screen: no key presses, no mouse movement, no item copying. Screenshots never leave your machine.

## Install

In Scalpel, open Settings → Plugins, install **Stash Ninja**, then open one of the windows above and press Ctrl+R. If nothing happens, check the hotkey in the **Stash Ninja** tab.

To try a pre-release instead, download its `plugin.js` and `manifest.json` from [Releases](https://github.com/scalpelpoe/scalpel-stash-ninja/releases) into one folder, turn on developer mode (Settings → Developer) and pick the folder with **Load unpacked plugin...**.

Needs Scalpel 1.1.0 or newer on Windows, and the game windowed or windowed fullscreen. The first run downloads the OCR engine (a few MB).

It replaces [Ritual Ninja](https://github.com/portlek/scalpel-ritual-ninja) and [Rune Price Checker](https://github.com/portlek/scalpel-expedition): remove or disable those two.

## Stash and inventory

Works in any tab type, normal, quad or special, and in the inventory, including a Titan's 20 extra slots. Both are also found in the **controller** interface; the other windows are only read in the mouse and keyboard one so far.

![The runes tab and the inventory, each with its own total; a hovered row outlines its item](docs/example-inventory.v3.webp)

<details>
<summary>More tabs</summary>

![A normal tab](docs/example-regular.v4.webp)

![The currency tab](docs/example-currency.v2.webp)

![The essence tab](docs/example-essence.v4.webp)

</details>

- Each label is the total for the stack, **gold** from one divine up.
- **Blue with ≥** is a lower bound: several items share that icon (uncut gems of every level, a few runes), and the cheapest counts.
- **?** is an item that is not on the currency exchange or was not recognised, **–** one without a price.

## Ritual window

![The rewards to choose from and the deferred ones, each with a total](docs/example-ritual-deferred.v2.webp)

- The box lists the rewards you can still choose and the ones you **deferred**, each with a total. Greyed-out rewards you cannot afford are priced too.
- **Uniques** are priced for an ordinary roll on their plain base.
- **Blue** is a range: the picture fits several items.
- **?** is a reward that was not recognised (rares and other gear), **–** one without a price.

If the game applies your **item filter** to this window, hidden rewards are greyed out and some cannot be told apart. The plugin warns you when it is on (not on Linux). To turn it off, close the game and set this under `[UI]` in `Documents\My Games\Path of Exile 2\poe2_production_Config.ini`:

```ini
apply_item_filter_to_ritual=false
```

## Runeshape Combinations

![The list with the price of every reward](docs/example-runeshape.v1.webp)

Each label is the total for the row, with the price of one item after it. The most valuable reward is **green**; **???** has no price or could not be read.

## Currency Exchange

Open the list of items (**I Want** or **I Have**) and press the hotkey. After scrolling or changing the category, press it twice.

![The list of essences with the difference between the markets of each, and the best flips](docs/example-exchange.v3.webp)

- `277 ex → 1.31 div` and `+67%` mean: buy for 277 exalted, sell for 1.31 divine, and you have 67% more.
- The box lists the **best flips** by profit times volume (`div/h`, divines traded per hour). Click **Profit** or **Volume** to sort by it.
- Items without two busy markets show just their price.

The rates are **averages of past trades, not live offers**, and leave out the gold fee. Check the ratio in game before you buy.

## Well of Souls

Reveal the three choices, **point at the item above them** and press the hotkey.

![The three choices for a Molten Shortsword, each with its tier, its roll and the range of that tier; above them the item, its kind and that they are suffixes](docs/example-souls.v1.webp)

- Each choice shows its tier for that item (gold for T1), the roll as it was read, and what the tier can roll. `T1/T2` means that either fits. Check the roll before you confirm.
- For uniques the label is the roll against the highest one, as `7/8`; `Fixed` has no roll.
- **The tooltip covers a choice?** Move the cursor off the item when the plugin asks. It remembers the item for 90 seconds (`Saved · Molten Shortsword`).
- **Not pointing at the item?** The tiers are then those of every kind of item that can have all three choices, named where they differ.

## Settings

In the **Stash Ninja** tab in Scalpel:

- **Hotkey:** Ctrl+R, unless Scalpel already uses it.
- **Currency:** Exalted, Chaos or Divine Orb, or **Auto**: divines from one divine up, exalted orbs below. For Runeshape Combinations, Auto takes the currency each reward trades in most.
- **Hide the prices when clicking in game:** restart Scalpel after changing it.
- **Reset places:** puts the boxes you dragged back.
- **Stash and inventory**, **Runeshape Combinations:** what to price, show and mark there.
- **Last reading** (developer mode only): what the last run saw, for a bug report.

## Something not recognised?

1. Turn **off** "Automatically manage color for apps" in Windows Settings → System → Display → Color management. With it on, the plugin may not detect any items ([#4](https://github.com/scalpelpoe/scalpel-stash-ninja/issues/4)). HDR is fine.
2. If that does not help, [open an issue](https://github.com/scalpelpoe/scalpel-stash-ninja/issues/new?template=not-recognised.yml). The form says how to get the picture and text it asks for.

## Development

```bash
npm install
npm test                 # also draws the labels on the testdata/ screenshots, in test-output/
npm run typecheck
npm run build            # writes dist/plugin.js and dist/manifest.json
npm run install:scalpel  # build and copy into Scalpel's plugins folder, then restart Scalpel
npm run icons            # rebuild src/data/icons.json, when a league adds items (Node 23.6+)
npm run well             # rebuild src/data/well-*.json from Scalpel's mod data and RePoE
npm run layouts          # rebuild src/data/layouts.json, the slots of the special tabs, from captures
npm run robust           # score the stash on other resolutions, HDR, brightness, ... (30 s)
npm run digits           # rebuild src/data/digits.json from the stash screenshots
```

Each window has its own folder in `src/`, with what they share in `src/core/` and the plugin's tab in `src/panel/`. How each one is read is explained at the top of its files.

## License

MIT. The Well of Souls part (`src/souls/`, `scripts/well/`, `src/data/well-*.json`) is based on [Well of Souls for Scalpel](https://github.com/sengokudaikon/scalpel-well-of-souls), © 2027 sengokudaikon, MIT ([license](src/souls/LICENSE)).
