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
