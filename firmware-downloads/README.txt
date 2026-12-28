Toffee Module firmware and macOS updater
Local candidates for comparison, 28 December 2026

Badge Chase now crossfades neighbouring LEDs with a soft trailing glow.
The speed and direction stay the same across all four builds.

Close other configurator tabs and HID clients. Connect only the intended
Module. The firmware estimates current from LED output. It cannot measure
USB current. Both unlimited builds can overload the board or cause a
disconnect. Use a physical meter for current measurements.

All four builds support lighting protocol 3 with 43 VIA underglow options
including Off, 45 front options and 6 independent badge options. Existing
saved underglow effects remain readable until changed.

  normal.uf2                 Normal 940 mA, profile 13
    Default choice. Estimated whole-board limit of 940 mA. New boards
    start with cycling rainbow lighting.

  usb-500ma.uf2              500 mA USB, profile 17
    Estimated whole-board limit of 485 mA. The fitted baseline is 75 mA
    and the LED allowance is 410 mA. The 15 mA headroom is smaller than
    some observed errors. Actual current can exceed 500 mA. The limit
    still needs meter verification. Profile 15 identifies the previous
    450 mA release.

  current-unlimited.uf2      Normal with current limiting disabled, profile 14
    Retains ordinary saves and startup. Saved high output can return.

  manual.uf2                 Unlimited measurement, profile 0x8006
    Build 0x26122801 starts dark. Raw test output spans 0–255 with no
    current limiter or timeout. Test lighting changes stay in memory.
    It retains the older informational current estimator.

The three normal options rescale front and badge output to 190/255 and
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
  .venv/bin/python flash_module.py normal.uf2 --usb-location 0xYOUR_LOCATION \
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

The included manifest.json lists the SHA-256 digest for each UF2.
The source checkpoint for the Python tools and unchanged firmware is
290806e6237faf822cb1c894348c69d0c159b085 on the local screenless-pcb branch
of https://github.com/ToffeeStudio/qmk_firmware. This checkpoint must be
available to recipients before distributing binaries. The GPL license is
included. Private backups and settings are excluded.

Clone the complete repository, including its pinned submodules:
  git clone --recursive https://github.com/ToffeeStudio/qmk_firmware.git
  cd qmk_firmware
Check out the corresponding commit above, then initialise its exact submodules:
  git checkout 290806e6237faf822cb1c894348c69d0c159b085
  git submodule update --init --recursive
Install QMK's build dependencies as described in docs/getting_started_build_tools.md.
These commands build only; they do not flash or change a connected board:
  normal: make toffee_studio/module:via -j1
  manual: make toffee_studio/module:via -j1 MODULE_EXTENSIVE_TEST=yes MODULE_POWER_CALIBRATION=yes MODULE_MANUAL_MEASUREMENT=yes MODULE_TEST_BUILD_ID=0x26122801
  current-unlimited: make toffee_studio/module:via -j1 MODULE_CURRENT_UNLIMITED=yes
  usb-500ma: make toffee_studio/module:via -j1 MODULE_USB_500MA=yes
Output: toffee_studio_module_via.uf2. Read the Module rules.mk and board README
for build contracts and experimental-mode limitations. Source and library
licenses are retained in the source repository; do not redistribute binaries
without retaining access to their corresponding source and these instructions.
