Toffee Module firmware and macOS updater
29 December 2026

Close other configurator tabs and HID clients. Connect only the intended
Module. The firmware estimates current from LED output. It cannot measure
USB current. Both unlimited builds can overload the board or cause a
disconnect. Use a physical meter for current measurements.

All four profiles support lighting protocol 3 with 43 VIA underglow options
including Off, 45 front options and 6 independent badge options. Existing
saved underglow effects remain readable until changed.

  normal-COLOUR.uf2                 Debug 940 mA, profile 19
    Optional Debug build. Estimated whole-board limit of 940 mA. New boards
    start with the blue shade for their edition.

  usb-500ma-COLOUR.uf2              Default 500 mA USB, profile 18
    Estimated whole-board limit of 485 mA. The fitted baseline is 75 mA
    and the LED allowance is 410 mA. The 15 mA headroom is smaller than
    some observed errors. Actual current can exceed 500 mA. The limit
    still needs meter verification. Profile 15 identifies the previous
    450 mA release.

  current-unlimited-COLOUR.uf2      Normal with current limiting disabled, profile 20
    Retains ordinary saves and startup. Saved high output can return.

  manual.uf2                 Unlimited measurement, profile 0x8006
    Build 0x26122801 starts dark. Raw test output spans 0–255 with no
    current limiter or timeout. Test lighting changes stay in memory.
    It retains the older informational current estimator.

The three regular options cap the front at 30 and the badge at 36 and
use a one-second dark startup followed by a one-second fade. Both physical
Shift keys held before plugging in save brightness zero in all zones.
Other preferences, layers and macros are preserved. Escape on startup
retains the existing EEPROM reset and bootloader entry. Interrupted
flashing may require separate bootloader recovery.

After reboot, both updaters check that USB is ready, the lighting startup
sequence has finished and the keyboard's uptime is advancing. Settings
restoration waits for these checks. A stalled startup times out after five
seconds. The measurement build stays dark. This quick check cannot rule out
a later restart.

Choose white, blue or black for COLOUR in filenames. When a Module reports
its colour, the browser selects the matching file and both updaters verify
the colour before restoring settings. For older boards or a board already
in bootloader mode, confirm the colour from the physical case.

Browser:
Use desktop Chrome/Edge with WebHID and WebUSB on HTTPS or localhost. Choose a
version and press Update firmware. Approve Module and RP2 Boot when prompted.
The page backs up locally, enters bootloader, writes via PICOBOOT, reads back
every affected byte, reboots and verifies/restores VIA. No manual UF2 copying
or Python installation is needed. A reconnect permission may be required.
Recovery settings and original affected sectors are stored in this browser's
IndexedDB, never uploaded. Download them optionally; clearing site data removes
them. They are not a full-device dump. Failed backup prevents writing; uncertain
writes are not retried automatically. Actual browser recovery on22 October
completed after early, halfway and near-end software USB interruptions, including
reconnect/settings verification. Those tests did not remove electrical power.
Physical boot/reset can enter bootloader if application HID is unresponsive.
Do not confuse firmware download or bootloader entry with a completed flash.

Native updater (macOS only; dependencies are not bundled):
  brew install hidapi libusb
  python3 -m venv .venv
  .venv/bin/pip install -r requirements.txt
  .venv/bin/python flash_module.py --help

Both Python files must stay together. 'hid' is the ctypes package, NOT 'hidapi'.
Freshly identify the physical USB location and expected RP2 bootloader serial.
Do NOT copy someone else's location/serial from old logs. The updater requires
these explicitly and validates them again before any write:
  .venv/bin/python flash_module.py usb-500ma-COLOUR.uf2 --usb-location 0xYOUR_LOCATION \
    --bootloader-serial YOUR_VERIFIED_SERIAL --boot-drive /Volumes/RPI-RP2 \
    --recovery-dir ./recovery --start-mode application --check
Remove --check only when ready to flash. See --help for already-bootloader mode;
it requires a previously captured module-settings.json backup.

To inspect current macOS application interfaces without writing:
  .venv/bin/python -c "import flash_module; print(flash_module.registry_locations())"
Use macOS System Information > USB / ioreg to inspect bootloader identity at
the same physical connection. If identity is unknown, use manual UF2 copying
with only the intended RP2 connected rather than inventing values.

The updater archives the selected candidate and private VIA settings before
booting, validates UF2 and copies once. Keep manifest.json alongside these
images so the updater can check the image hash and expected power profile.
It restores VIA settings after startup and reads them back.
No full-flash readback/attestation is provided. Normal lighting/overrides remain
in on-board storage; the VIA JSON covers only keymap, macros and layout.
Never publish private backups: macros may contain personal text.
On a copy failure STOP: don't loop/retry writes blindly. Keep the recovery copy.

The manifest lists SHA-256 digests. See LICENSE and the corresponding
source for the updater and three regular builds at commit aac5c20a54904899204e4e40f0a1cd111e23e244.
For the unchanged raw measurement image use 290806e6237faf822cb1c894348c69d0c159b085.

  git clone --recursive https://github.com/ToffeeStudio/qmk_firmware.git
  cd qmk_firmware
Check out the corresponding commit above, then initialise its exact submodules:
  git checkout aac5c20a54904899204e4e40f0a1cd111e23e244
  git submodule update --init --recursive
Install QMK's build dependencies as described in docs/getting_started_build_tools.md.
These commands build only; they do not flash or change a connected board:
  python3 keyboards/toffee_studio/module/tools/build_editions.py --edition all --profile all --output .build/images
Read the Module rules.mk and board README
for build contracts and experimental-mode limitations. Source and library
licenses are retained in the source repository; do not redistribute binaries
without retaining access to their corresponding source and these instructions.
