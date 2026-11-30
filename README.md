# Vault

A local, visual browser for the Magic: The Gathering Arena collection in
`data/mtga-collection.json`.

## Run locally

```bash
source ~/.nvm/nvm.sh
npm install
npm run dev
```

Open `http://localhost:3000`.

## Browse the collection

The sidebar combines colors or color identity, rarities, card types, mana ranges,
subtypes, sets, ownership, legality, keywords, creature stats, artwork, printing,
release dates, paper prices, and special properties. Rarity and card-type choices
match any selected value; separate filter groups combine together. Color matching
can use any, all, exact, or within the selected colors (including colorless cards).

Switch between gallery and list views, remove individual filter chips, and sort
in either direction. Click a card to see its rules, full-resolution image, and
format legality. On mobile, use the Filters button to open the filter drawer.

Card details fit the viewport without scrolling: use the Rules, Printing, and
Legality tabs, then Previous/Next for longer content. The full card image stays
visible on iPad; narrow windows have a separate Card tab. Touch controls use
larger targets, and the Close button always stays visible.

Mana costs and color filters use locally cached Scryfall SVG symbols. After
refreshing the collection, run `node scripts/refresh-symbols.mjs` to fetch any
new symbols. Screen-reader labels retain the full mana descriptions.

Run `node scripts/verify-filters.mjs` with Node 24+ to check the filtering logic.

## Set legend

**Set Legend** opens a three-column overlay on iPad and desktop, defaulting to
current Standard sets. **All Historic sets** shows the full released Arena set
archive, including sets represented by only a few cards. Names and cached SVG
icons are independent of the cards in your collection. Narrow phones use one
column; the list scrolls inside the overlay, with its close control always visible.

Run `npm run data:sets` to refresh public Arena set metadata and icons. The script
uses Scryfall's Arena-available printings and the Standard list verified against
[Wizards' Standard page](https://magic.wizards.com/en/formats/standard). Update
its Standard codes when releases or rotation change the format. Through the
Omenpaths is included from Wizards' list even when Scryfall omits its Arena flag.
Set membership is not used to decide individual card legality.

## Replace the collection

Use **Upload collection** and choose an Arena JSON export containing
`{"cards":[{"grpId":75452,"owned":2}]}`. A bare array or `arenaId` instead of
`grpId` is also accepted. Confirm the replacement after reviewing its card and
copy counts. An empty array clears collection ownership only, not decks.

Uploads are browser-only: no backend or server-file changes are needed. The
collection and a retained card catalog are saved atomically in IndexedDB,
separately from deck Local Storage. Cards omitted from the new collection keep
their metadata for deck images, statistics, and copy limits, with ownership zero.
Deck names, quantities, and the active deck are unchanged.

Previously unseen Arena IDs are looked up directly from the browser using
Scryfall's API. Only those IDs are sent; ownership counts, the file, and decks
are not uploaded. Lookups are sequential, rate-limited, cancellable, and cached.
Unmatched IDs and their counts remain saved, with a warning that they cannot be
displayed. Network failures, invalid files, and failed saves leave the previous
collection intact. Files are limited to 5 MB and 50,000 unique Arena IDs.

The uploaded collection stays in this browser and site address, including on
iPad; it does not sync between devices. Keep the original JSON file as a backup
because clearing website storage can remove it. The bundled collection remains
the default on a fresh browser. Concurrent replacements are detected on save.

Run `node scripts/verify-collection-import.mjs` with Node 24+ to check uploads.

## Build decks

Use the Collection / Deck Builder tabs to switch modes. Create and name a deck,
then use **+ Add** on collection cards (gallery or list), or **Add to deck** in a
card preview. The active deck stays selected between modes and page reloads.

Choose **Deck format**: Standard, Alchemy, Pioneer, Historic, or Timeless, including
Traditional (best-of-three) variants. New decks default to Standard; older backups
keep their cards and have no selected format until you choose one. Brawl and
event-specific Limited pools are not included. The collection's gallery, list,
search, and filters operate only on the active deck's legal card pool. Format
choices persist in Local Storage and exported backups.

Legality uses each card's cached Scryfall legality, including legal older printings,
plus the [Arena best-of-one exceptions](https://magic.wizards.com/en/banned-restricted-list)
for Leyline of Resonance in Standard and Tibalt's Trickery in Pioneer. Traditional
formats do not apply those best-of-one-only bans. Timeless restricted cards have
a one-copy cap shared across printings. Unknown, banned, or nonlegal cards cannot
be added. Switching formats never deletes cards: incompatible cards and excess
restricted copies appear in a collapsed **Needs review** section, outside the
normal legal-card groups. Totals include these retained cards. Cached legality can
age; refresh metadata when releases, bans, or rotation change a card's status.

Deck Builder lets you adjust quantities, remove cards, and delete decks after
confirmation. Basic lands have no copy limit; nonbasic lands and other cards are
capped at four copies per name across all printings. Basic lands are identified
by the **Basic** supertype, not by land subtypes such as Forest or Island, following
[Comprehensive Rules 100.2a and 205.4c](https://magic.wizards.com/en/rules).
Card details also provide minus/plus controls for the active deck.
Older nonbasic counts above four are capped in memory with a notice to save the
update; imports apply the same limit. Cards with unavailable metadata are
preserved until their types are known, so loading cannot trim basic lands.
Counts above recorded ownership are allowed for planning. This version does not
enforce minimum deck size or card-text copy-limit exceptions, and does not provide
a separate sideboard. If a sideboard is added,
the four-copy limit must span the combined main deck and sideboard (rule 100.4a).

The deck summary counts creatures, other spells, and lands by quantity. Its mana
curve includes all nonland cards, with separate creature/other-spell segments,
zero-cost and seven-plus buckets, and a quantity-weighted average mana value.
Card type uses the front face, with lands taking precedence over creature type;
cards with unavailable metadata are called out and excluded from these analyses.

Decks automatically save to `localStorage` under `vault.decks.v1`. Only deck
names, formats, IDs, quantities, and timestamps are stored; card metadata and imagery
continue to come from the collection. Storage is specific to this browser and
site address, and is not cloud-synced. Safari storage eviction, clearing site
data, Private Browsing, or changing the site address can make decks unavailable.

Use **Export backup** to save all decks as a JSON file in Files. **Import backup**
validates the file and adds new copies without replacing existing decks. Unknown
Arena IDs are retained. Failed saves show a warning and preserve edits in memory
for export. Corrupt stored data is not overwritten; the recovery controls let
you download it before an explicitly confirmed reset. Other browser tabs receive
saved changes; conflicting unsaved changes require export/reload before editing.

Run `node scripts/verify-decks.mjs` with Node 24+ to check the deck data model.
Run `node scripts/verify-formats.mjs` to check format rules, backup compatibility,
and the set legend's catalog and icons.

## Refresh card metadata

On the local Linux setup, leave Arena logged in on its home screen and run:

```bash
mtga-collection-update
```

This saves per-account exports, replaces `data/mtga-collection.json` with the
current account's ownership, and refreshes `public/data/cards.json` from Scryfall.
It does not commit or push. Review and commit both files, then push to `main` to
deploy GitHub Pages. Use `--export-only` to save snapshots without changing this
project, or `--project-dir /path/to/deck-builder` to target another checkout.
The command is installed locally in `~/.local/bin`; it is not shipped by npm.
Browser-uploaded collections still override the bundled data.

To refresh metadata from the existing source JSON without exporting Arena:

```bash
npm run data:refresh
```

The refresh script downloads Scryfall's compressed Default Cards export,
matches each `grpId` to its `arena_id`, and writes the compact collection data
used by the interface to `public/data/cards.json`. This approach avoids making
one network request per card. Arena IDs not present in Scryfall are retained in
the output's `missingArenaIds` array.

Card metadata and imagery are provided by Scryfall. Magic: The Gathering is
property of Wizards of the Coast. This project is unaffiliated with either.
# GitHub Pages

The site deploys to https://markdlabrecque.github.io/deck-builder/ from pushes to
`main` using `.github/workflows/pages.yml`. In repository Settings → Pages,
choose **GitHub Actions** as the source before the first deployment.

`npm run build:pages` uses the installed Next.js static exporter to write `out/`.
It sets the repository base path for scripts, styles, data, icons, and social
images. Only `out/` is uploaded; no application server is required. The regular
`npm run dev` / `npm run build` Vinext workflow is unchanged.

Decks and uploaded collections remain browser-local. Localhost and GitHub Pages
use separate storage; export/import a deck backup to transfer decks.
