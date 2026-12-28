/** The Runeshape Combinations screenshots with every reward known. */
import { prices } from '../support'

/** Expected rewards, top to bottom, as "stack x poe.ninja name". */
export const CASES: Record<string, string[]> = {
  // Issue #3 of Rune Price Checker, cropped: a screenshot with HDR on, about
  // three times as bright as the game drew it.
  'runeshape10-crop': [
    '1x Swift Alloy',
    '2x Chaos Orb',
    '3x Orb of Alchemy',
    '3x Exalted Orb',
    '1x Orb of Alchemy',
    '1x Chaos Orb',
    '2x Exalted Orb',
    '1x Runic Alloy',
    '1x Regal Orb',
    '1x Exalted Orb',
  ],
  // In-game 2026-12-17, cropped: the row under the mouse glows into the dark
  // page around it, which ran it together with the row above.
  'runeshape6-crop': [
    "4x Blacksmith's Whetstone",
    "4x Arcanist's Etcher",
    "4x Armourer's Scrap",
    '2x Regal Orb',
    "1x Gemcutter's Prism",
    "1x Glassblower's Bauble",
    '2x Orb of Transmutation',
    '2x Orb of Augmentation',
    "2x Artificer's Orb",
    '1x Regal Orb',
    "2x Arcanist's Etcher",
  ],
  // Issue #3, cropped: plates barely light enough to pass for plates.
  'runeshape5-crop': ['1x Greater Inspiration Rune', '1x Greater Mind Rune', '1x Greater Rebirth Rune'],
  // In-game 2026-12-15, cropped: a short row's text and icons cut its plate
  // lines for longer than a plain break, splitting it into two short bands.
  'runeshape4-crop': [
    '1x Perfect Chaos Orb',
    '1x Perfect Exalted Orb',
    '1x Perfect Orb of Transmutation',
    '1x Perfect Orb of Augmentation',
    '3x Chaos Orb',
  ],
  // In-game 2026-12-14, cropped: ornaments on the second plate split its icons
  // from its text, which drew a "???" label between the two rows.
  'runeshape3-crop': ["1x Vorana's Saga", '3x Greater Exalted Orb'],
  // In-game 2026-12-07, cropped: taller rows carry their icons above the text.
  'runeshape2-crop': [
    '3x Greater Regal Orb',
    '3x Greater Chaos Orb',
    '3x Greater Exalted Orb',
    '1x Greater Chaos Orb',
    '1x Greater Exalted Orb',
    '1x Greater Regal Orb',
  ],
  runeshape1: [
    "6x Blacksmith's Whetstone",
    "6x Arcanist's Etcher",
    "6x Armourer's Scrap",
    "4x Blacksmith's Whetstone",
    "4x Arcanist's Etcher",
    "4x Armourer's Scrap",
  ],
}

/** The saved prices, with stand-in entries (not real prices) for rewards on the
 *  screenshots they lack: the tests check the reading, not the nearest other name. */
export const runesPrices = () => [
  ...prices('runes/prices.json'),
  ...['Greater Rebirth Rune', 'Swift Alloy', 'Runic Alloy'].map((name) => ({ name, category: 'verisium', chaosValue: 1 })),
]
