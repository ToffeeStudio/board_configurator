# Toffee board configurator

Configure the Toffee Module’s keys and lighting, and install firmware through the
[VIA-based web configurator](https://board-configurator.onrender.com/).

## Local development

Install Bun and Node.js 18 or newer. Use desktop Chrome or Edge for USB access.

```sh
bun install --frozen-lockfile
bun run dev
```

Open the local URL printed by Vite. Add `?debug=1` for developer tools, including
**Connect emulated board** for testing without a keyboard. Use `?debug=0` to exit
Debug mode.

```sh
bun test
bun run build
```

`bun run build` regenerates keyboard definitions and builds the site into `dist/`.
Render runs Vite against the checked-in definitions. To reproduce that build
locally, run `bun run vite build`.

## Project layout

| Folder | Contents |
| --- | --- |
| `src/` | React app, USB communication and TypeScript declarations |
| `public/` | Static assets and keyboard definitions |
| `firmware-downloads/` | Release files packaged and served by Vite |
| `scripts/` | Definition generation, firmware packaging and build helpers |
| `tests/` | Automated tests, browser checks and manual hardware tools |
| `docs/` | [Development and release history](docs/history.md) |

Use the [firmware updater](https://board-configurator.onrender.com/toffee-firmware/)
for a normal update or to recover an interrupted one.

## Module editions

The configurator reads the case ID and previews the default keycaps and badge.
It cannot detect custom keycap or stone swaps.

| Edition | Keycaps | Esc and Enter | Badge |
| --- | --- | --- | --- |
| Blue | White with blue legends | Ice blue with white legends | Grey Cat’s Eye |
| White | White with black legends | Black with white legends | Natural Crystal |
| Black | Charcoal with darker modifiers and white legends | Ice blue with white legends | Black Glass |

The updater matches each power profile to the connected edition. A board
already in BOOTSEL, an earlier build without an ID or a return from the
edition-neutral Unlimited measurement test requires a colour selection.
Recovery from a saved update keeps that update's original file.

From this repository, with the firmware repository alongside it, prepare
a fresh release locally. Use new scratch paths for each run.

```sh
work=$(mktemp -d)
python3 ../firmware/keyboards/toffee_studio/module/tools/build_editions.py \
  --edition all --profile all --output "$work/images"
bun scripts/package-firmware.ts "$work/images" firmware-downloads/manual.uf2 \
  ../firmware "$work/release"
```

The public bundle contains the three USB images. The Debug bundle adds
the 940 mA and current-unlimited profiles for each edition plus the one
original measurement image. The packaging step checks its pinned SHA-256.
