import {EDITIONS, type Edition} from '../../utils/toffee_studio/edition';
import {HALO} from '../../utils/themes';
import {useEffect, useRef, useState} from 'react';
import styled from 'styled-components';
import {DEBUG_ENABLED, FIRMWARE_PATH} from '../../config/debug';
import {chooseModule, fetchFirmware, grantedModules, firmwareCatalogue, matchFirmware, FirmwareChoice, FirmwareConnection} from './firmware-update';
import {chooseBootloader, flashBrowserFirmware, grantedBootloader} from './firmware-webusb';
import {FirmwareRecovery, readRecoveries, recoveryHash, saveRecovery} from './firmware-recovery';
import {requireInstallerTarget} from './desktop-target';
import {BrowserUSB, FLASH_BASE, PicobootDevice} from './picoboot';
import {usbStep} from '../../utils/toffee_studio/usb-step';

const Page = styled.main`
  box-sizing: border-box; position: fixed; inset: 0; overflow: auto; z-index: 40;
  padding: 28px max(24px, calc((100vw - 640px) / 2)); background: ${HALO.base}; color: ${HALO.text};
  font: 16px/1.5 system-ui, sans-serif;
  h1 {font-size: 30px; margin: 24px 0 8px;}
  p {font-size: 16px;} small {font-size: 13px; color: ${HALO.muted};}
  section {padding: 24px; margin: 20px 0; border: 1px solid ${HALO.line}; border-radius: 12px; background: ${HALO.surface};}
  button, select {font: inherit; color: inherit; border: 1px solid ${HALO.ambient}; border-radius: 7px; padding: 10px 14px; background: ${HALO.selected}; margin: 6px 10px 6px 0; max-width: 100%;}
  button {cursor: pointer; width: 100%; background: ${HALO.accent}; color: ${HALO.onAccent}; font-weight: 650; margin: 12px 0 0;}
  nav {display:flex;flex-wrap:wrap;gap:8px 20px;}
  nav [aria-current] {font-weight:bold;}
  button:disabled {opacity: .6; cursor: not-allowed;}
  button:focus-visible, a:focus-visible, select:focus-visible, summary:focus-visible {outline: 2px solid ${HALO.accent}; outline-offset: 3px;}
  select {width: 100%; margin: 6px 0 0;} a {color: ${HALO.accent};} label {display: block; margin: 0;}
  .warning {border-left: 4px solid #dbb665; padding-left: 14px; color: #f1d49f;}
  .status {white-space: pre-wrap; margin: 14px 0 0;}
  .support {margin-top: 20px; border-top: 1px solid ${HALO.line}; padding-top: 16px;}
  summary {cursor: pointer; color: ${HALO.muted};} .exports a {display: block; margin: 12px 0;}
  code {overflow-wrap: anywhere;} progress {width: 100%; accent-color: ${HALO.accent};}
`;
const desktop = typeof location !== 'undefined' && location.protocol === 'toffee:';

const pause = () => new Promise(resolve => setTimeout(resolve, 250));
export function FirmwareUpdate() {
  const qualifyInstaller = desktop && Boolean(window.toffeeDesktop?.qualifyInstaller);
  const installerDisabled = desktop && !qualifyInstaller;
  const usb = (navigator as Navigator & {usb?: BrowserUSB}).usb;
  const factory = Boolean(window.toffeeDesktop?.factory);
  const params = new URLSearchParams(location.search);
  const recovery = params.has('recovery');
  const newBoard = factory && !recovery && params.has('new');
  const factoryWindows = factory && window.toffeeDesktop?.platform === 'win32';
  const restartUrl = FIRMWARE_PATH + (newBoard ? '/?new=1' : '/');
  const [choices, setChoices] = useState<FirmwareChoice[]>([]);
  const debugBuilds = DEBUG_ENABLED && !factory;
  const [selected, setSelected] = useState('usb-500ma');
  const [backup, setBackup] = useState<FirmwareRecovery | null>(null);
  const [backups, setBackups] = useState<FirmwareRecovery[]>([]);
  const [recoverySelection, setRecoverySelection] = useState('');
  const [recoveryConnection, setRecoveryConnection] = useState('bootloader');
  const [sameBoard, setSameBoard] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [ownsPage, setOwnsPage] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'bootloader' | 'verify' | 'done' | 'failed'>('idle');
  const [busy, setBusy] = useState(false);
  const active = useRef(false), writeStarted = useRef(false);
  const actionButton = useRef<HTMLButtonElement>(null);
  const [exports, setExports] = useState<{settings: string | null; sectors: string | null} | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [message, setMessage] = useState(newBoard ? 'Connect one new Module PCB in BOOTSEL.' :
    recovery ? 'Reconnect the same keyboard, then select its saved update.' : 'Your settings are backed up before the update.');
  const [error, setError] = useState(false);
  const [edition, setEdition] = useState<Edition>();
  const [unknown, setUnknown] = useState(false);
  const profiles = choices.filter((entry, index) => choices.findIndex(v => v.id === entry.id) === index);
  const choice = recovery && backup ? backup.choice : profiles.find(entry => entry.id === selected);
  const needsColour = selected !== 'manual' && (newBoard || (recovery ? recoverySelection === 'none' : unknown));
  const target = (recovery && backup) || phase !== 'idle' ? backup?.choice :
    choices.find(entry => entry.id === selected && entry.edition === (selected === 'manual' ? undefined : edition));
  useEffect(() => {
    let release: (() => void) | undefined, cancelled = false;
    if (!navigator.locks) {setMessage('This browser needs Web Locks. Use current desktop Chrome or Edge.'); setError(true); return;}
    void navigator.locks.request('module-firmware-update', {ifAvailable: true}, lock => {
      if (cancelled) return;
      if (!lock) {setMessage('Another update page is open. Close it, then reload this page.'); setError(true); return;}
      setOwnsPage(true);
      return new Promise<void>(resolve => {release = resolve;});
    }).catch(failure => {setMessage(failure.message); setError(true);});
    return () => {cancelled = true; release?.();};
  }, []);
  useEffect(() => {
    fetch(debugBuilds ? '/firmware-downloads/debug/manifest.json' : '/firmware-downloads/manifest.json', {cache: 'no-store'}).then(async response => {
      if (!response.ok) throw new Error('Firmware catalogue unavailable.');
      const entries: FirmwareChoice[] = await response.json();
      setChoices(firmwareCatalogue(entries, debugBuilds));
    }).catch(failure => {setMessage(failure.message); setError(true);});
    readRecoveries().then(saved => {setBackups(debugBuilds ? saved : saved.filter(record => record.choice.id === 'usb-500ma' && record.choice.mode === 'normal')); setStorageReady(true);})
      .catch(failure => {setMessage('Local recovery storage unavailable: ' + failure.message); setError(true);});
  }, []);
  useEffect(() => {
    if (!busy && phase !== 'bootloader' && phase !== 'verify') return;
    const warn = (event: BeforeUnloadEvent) => {event.preventDefault(); event.returnValue = '';};
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy, phase]);
  useEffect(() => {
    if (!busy && (phase === 'bootloader' || phase === 'verify')) {
      actionButton.current!.focus({preventScroll: true});
      actionButton.current!.scrollIntoView({block: 'nearest'});
    }
  }, [busy, phase]);
  useEffect(() => {
    if (!backup) return;
    const settings = backup.settings ? URL.createObjectURL(new Blob([JSON.stringify(backup.settings, null, 2)], {type: 'application/json'})) : null;
    const sectors = backup.originalSectors ? URL.createObjectURL(new Blob([backup.originalSectors], {type: 'application/octet-stream'})) : null;
    setExports({settings, sectors});
    return () => {if (settings) URL.revokeObjectURL(settings); if (sectors) URL.revokeObjectURL(sectors);};
  }, [backup]);
  const run = async (operation: () => Promise<void>) => {
    if (active.current) return;
    active.current = true; setBusy(true); setError(false);
    try {await operation();}
    catch (failure) {
      setMessage((failure as Error).message); setError(true);
      console.error('Firmware updater:', (failure as Error).message);
    } finally {active.current = false; setBusy(false);}
  };
  const desktopLocation = async (mode: ToffeeUsbMode, saved?: FirmwareRecovery, serial?: string) => {
    if (!desktop) return undefined;
    if (saved && !saved.usbLocation) {
      throw new Error('This backup does not identify the original USB port. Keep it for support.');
    }
    return requireInstallerTarget(mode, await window.toffeeDesktop!.installerTarget(mode), saved?.usbLocation, serial);
  };
  const verify = async (device: HIDDevice, saved: FirmwareRecovery) => {
    if (!['verified', 'complete'].includes(saved.status)) throw new Error('Firmware bytes must be verified before restoring settings.');
    await desktopLocation('module', saved);
    if (!device.opened) await usbStep(device.open(), 'keyboard open');
    const next = new FirmwareConnection(device);
    try {
      setMessage('Checking firmware and waiting for lighting startup…');
      await next.verify(saved.choice);
      if (saved.settings) {
        setMessage('Restoring and checking your VIA keymap, macros and layout…');
        await desktopLocation('module', saved);
        await next.restoreSettings(saved.settings);
      }
      const completed: FirmwareRecovery = {...saved, status: 'complete'};
      await saveRecovery(completed); setBackup(completed); setBackups(await readRecoveries());
      setPhase('done'); setPercent(100);
      setMessage(newBoard ? 'Board programmed. Firmware readback and startup verified.' :
        saved.settings ? 'Update complete. Firmware bytes and VIA settings verified. Please check normal typing.' :
        'Firmware recovered and keyboard checks passed. No saved VIA backup was available; check your keymap and normal typing.');
    } finally {await usbStep(device.close(), 'keyboard close').catch(failure => console.warn('Keyboard cleanup:', failure.message));}
  };
  const flash = async (device: PicobootDevice, saved: FirmwareRecovery, bytes: Uint8Array) => {
    if (writeStarted.current) throw new Error('This update was already attempted. No automatic flash retry.');
    await desktopLocation('bootloader', saved, device.serialNumber);
    writeStarted.current = true;
    let preserved = saved;
    try {
      await flashBrowserFirmware(device, bytes, saved.choice.sha256,
        saved.originalSectors ? {serial: saved.serial!, sectors: saved.originalSectors} : null, async sectors => {
        preserved = {...saved, status: 'writing', serial: device.serialNumber, originalSectors: sectors,
          originalSha256: await recoveryHash(sectors)};
        setMessage('Saving original firmware sectors locally before writing…');
        await saveRecovery(preserved); setBackup(preserved); setBackups(await readRecoveries());
        await desktopLocation('bootloader', preserved, device.serialNumber);
      }, async verifiedBytes => {
        preserved = {...preserved, status: 'verified', verifiedBytes};
        setMessage('Saving verified result before restarting the keyboard…');
        await saveRecovery(preserved); setBackup(preserved); setBackups(await readRecoveries());
      }, (stage, done, total) => {
        setPercent(Math.round(done * 100 / total));
        setMessage(({read: 'Reading current firmware', write: 'Writing firmware', verify: 'Verifying firmware bytes'}[stage]) + `… ${done} / ${total} bytes`);
      });
    } catch (failure) {
      setPhase('failed'); throw failure;
    }
    setPhase('verify'); setBackup(preserved); setPercent(null);
    setMessage('Firmware written and byte-verified. Waiting for Module to reconnect…');
    const until = Date.now() + 10000;
    while (Date.now() < until) {
      const modules = await grantedModules();
      if (modules.length > 1) throw new Error('More than one Module is connected. Reconnect only the updated PCB.');
      if (modules.length === 1) {await verify(modules[0], preserved); return;}
      await pause();
    }
    setMessage('Firmware installed. Click Reconnect keyboard and select Module to finish checking your settings.');
  };
  const start = () => run(async () => {
    // Request device permission in the click's activation, before other awaits.
    const device = await chooseModule();
    const next = new FirmwareConnection(device);
    try {
      const usbLocation = await desktopLocation('module');
      setMessage('Checking keyboard colour…');
      // Read again on every attempt so a newly connected board always wins.
      const reported = selected === 'manual' ? undefined : await next.readEdition();
      if (selected !== 'manual' && !reported && !(unknown && edition)) {
        setEdition(undefined);
        setUnknown(true);
        setMessage('This firmware has no colour ID. Select the case colour, then press Update firmware again.');
        return;
      }
      const image = matchFirmware(choices, selected, reported ?? edition);
      setEdition(image.edition);
      setUnknown(false);
      setMessage('Validating selected firmware and preserving private VIA settings…');
      const bytes = await fetchFirmware(image);
      const saved: FirmwareRecovery = {version: 2, id: crypto.randomUUID(), createdAt: new Date().toISOString(),
        choice: image, settings: await next.readSettings(), status: 'prepared', serial: null,
        ...(usbLocation ? {usbLocation} : {}),
        targetImage: bytes, flashBase: FLASH_BASE, originalSectors: null, originalSha256: null, verifiedBytes: null};
      await saveRecovery(saved); setBackup(saved); setBackups(await readRecoveries());
      await desktopLocation('module', saved);
      setPhase('bootloader'); setMessage('Requesting bootloader. Keep the same PCB connected…');
      try {await next.enterBootloader();}
      catch (failure) {setPhase('failed'); throw new Error('Bootloader request outcome uncertain: ' + (failure as Error).message + ' No automatic retry.');}
      const until = Date.now() + 4000;
      while (Date.now() < until) {
        const bootloader = await grantedBootloader(usb!);
        if (bootloader) {await flash(bootloader, saved, bytes); return;}
        await pause();
      }
      setMessage('Keyboard is in update mode; typing and lighting are paused. Click Allow bootloader access and select RP2 Boot. The update then continues automatically.');
    } finally {if (device.opened) await usbStep(device.close(), 'keyboard close').catch(failure => console.warn('Keyboard cleanup:', failure.message));}
  });
  const recover = () => run(async () => {
    if (recoveryConnection === 'keyboard') {
      setPhase('verify');
      await verify(await chooseModule(), backup!);
      return;
    }
    // The chooser must run in this click, before fetching or reading storage.
    const device = await chooseBootloader(usb!);
    let saved = backup;
    if (!saved) {
      const usbLocation = await desktopLocation('bootloader', undefined, device.serialNumber);
      const image = matchFirmware(choices, selected, edition);
      const bytes = await fetchFirmware(image);
      saved = {version: 2, id: crypto.randomUUID(), createdAt: new Date().toISOString(), choice: image,
        settings: null, status: 'prepared', serial: null,
        ...(usbLocation ? {usbLocation} : {}),
        targetImage: bytes, flashBase: FLASH_BASE,
        originalSectors: null, originalSha256: null, verifiedBytes: null};
    } else if (!saved.targetImage) {
      setMessage('This older backup needs the exact original release. Checking its saved SHA-256…');
      saved = {...saved, targetImage: await fetchFirmware(saved.choice)};
    }
    await saveRecovery(saved); setBackup(saved); setBackups(await readRecoveries());
    setPhase('bootloader');
    await flash(device, saved, saved.targetImage!);
  });
  const advance = () => {
    if (phase === 'idle') return recovery || newBoard ? recover() : start();
    if (phase === 'bootloader') return run(async () => {
      const device = await chooseBootloader(usb!);
      await flash(device, backup!, backup!.targetImage!);
    });
    if (phase === 'verify') return run(async () => verify(await chooseModule(), backup!));
  };
  const buttonLabel = busy ? (phase === 'idle' ? 'Preparing update…' : phase === 'verify' ? 'Checking keyboard…' : 'Updating firmware…') :
    {idle: newBoard ? 'Flash firmware' : recovery ? 'Recover keyboard' : 'Update firmware', bootloader: 'Allow bootloader access', verify: 'Reconnect keyboard', done: 'Firmware updated', failed: 'Update stopped'}[phase];
  return <Page>
    {factory ? <nav aria-label="Flasher">
      <a href={FIRMWARE_PATH + '/?new=1'} aria-current={newBoard ? 'page' : undefined}>Flash a new board</a>
      <a href={FIRMWARE_PATH + '/'} aria-current={!newBoard && !recovery ? 'page' : undefined}>Update a programmed board</a>
      <a href={FIRMWARE_PATH + '/?recovery=1'} aria-current={recovery ? 'page' : undefined}>Recover an update</a>
    </nav> : <a href="/">← Configurator</a>}
    <h1>{newBoard ? 'Flash a new Module board' : recovery ? 'Recover your keyboard' : 'Module firmware update'}</h1>
    {installerDisabled && <p>Firmware files are available below. For an update, use the online configurator while desktop USB verification is in testing.</p>}
    <p>{newBoard ? 'Use the station’s known-good USB connection. With the board in BOOTSEL, connect it by USB.' :
      recovery ? 'Continue an interrupted update and restore your saved settings.' : 'Choose your firmware. We’ll install it and check your keyboard.'}</p>
    <section aria-label="Firmware update">
      {recovery && <>
        <label htmlFor="recovery-backup">Saved update</label>
        <select id="recovery-backup" value={recoverySelection} disabled={busy || phase !== 'idle' || !ownsPage || !storageReady} onChange={event => {
          setRecoverySelection(event.target.value);
          setBackup(event.target.value === 'none' ? null : backups.find(entry => entry.id === event.target.value)!);
          setConfirmed(false); setRecoveryConnection('bootloader');
          setMessage('Ready to recover. Select RP2 Boot when Chrome asks.'); setError(false);
        }}>
          <option value="" disabled>Select this keyboard’s update</option>
          {backups.map(saved => <option key={saved.id} value={saved.id}>{new Date(saved.createdAt).toLocaleString()} · {saved.choice.name} · {saved.choice.edition && saved.choice.edition + ' · '}{saved.status}</option>)}
          <option value="none">No saved backup — reinstall firmware</option>
        </select>
        {phase === 'idle' && backup && ['verified', 'complete'].includes(backup.status) && <>
          <label htmlFor="recovery-connection">Keyboard connection</label>
          <select id="recovery-connection" value={recoveryConnection} disabled={busy || phase !== 'idle'} onChange={e => {
            setRecoveryConnection(e.target.value);
            setMessage(e.target.value === 'keyboard' ? 'Ready to check your keyboard. Select Module when Chrome asks.' : 'Ready to recover. Select RP2 Boot when Chrome asks.');
          }}>
            <option value="bootloader">RP2 Boot — keyboard is in update mode</option>
            <option value="keyboard">Module — keyboard has restarted</option>
          </select>
        </>}
      </>}
      <label htmlFor="firmware-version">Firmware</label>
      <select id="firmware-version" aria-label="Firmware version" value={choice?.id || selected} disabled={busy || phase !== 'idle' || recovery && !!backup} onChange={e => {
        setSelected(e.target.value);
        setEdition(undefined);
        setUnknown(false);
      }}>
        {(recovery && backup ? [backup.choice] : profiles).map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
      </select>
      {needsColour && phase === 'idle' ? <>
        <label htmlFor="case-colour">Keyboard colour</label>
        <select id="case-colour" value={edition ?? ''} disabled={busy}
          onChange={event => setEdition(event.target.value as Edition)}>
          <option value="" disabled>Select the case colour</option>
          {EDITIONS.map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
        </select>
      </> : target?.edition ? <p>Keyboard colour · {target.edition}</p> :
        selected !== 'manual' && !recovery && <p><small>The updater reads your keyboard colour before choosing the firmware file.</small></p>}
      {recovery && recoverySelection && <>
        {recoverySelection === 'none' && <p className="warning">Your previous keymap cannot be restored without its backup. The firmware currently on the board may be incomplete.</p>}
        <p><label><input type="checkbox" checked={confirmed} disabled={busy || phase !== 'idle'} onChange={e => setConfirmed(e.target.checked)}/> {recoverySelection !== 'none' ? 'This backup belongs to the only keyboard connected.' : 'Only the intended keyboard is connected. I understand there is no saved keymap to restore.'}</label></p>
      </>}
      {qualifyInstaller && !recovery && phase === 'idle' && <label>
        <input type="checkbox" checked={sameBoard} disabled={busy} onChange={e => setSameBoard(e.target.checked)}/>
        {newBoard ? 'Only one new Module is connected, in BOOTSEL.' :
          'Only the intended keyboard is connected. I’ll keep it connected to the same USB port.'}
      </label>}
      {choice && choice.mode !== 'normal' && <p className="warning">No current limiting. Overload can disconnect the board. Use your physical meter.</p>}
      <button ref={actionButton} aria-describedby="firmware-status" disabled={needsColour && !edition && phase === 'idle' || installerDisabled || qualifyInstaller && !recovery && phase === 'idle' && !sameBoard || busy || !choice || !storageReady || !ownsPage || phase === 'done' || phase === 'failed' || !navigator.hid || !usb || recovery && (!confirmed || !recoverySelection)}
        onClick={advance}>{buttonLabel}</button>
      <p id="firmware-status" className="status" role={error ? 'alert' : 'status'} aria-live="polite">{message}</p>
      {percent !== null && !error && <progress aria-label="Firmware update progress" max={100} value={percent}/>}
      {newBoard && phase === 'done' && <p>Factory lighting uses the blue shade for the selected case colour.</p>}
      <p><small>{factory ? 'Keep this board connected until the result is shown.' :
        'Keep only this keyboard connected and close other keyboard tabs. Keep the cable connected until the update finishes. Chrome may ask for keyboard and bootloader access.'}</small></p>
      {(!navigator.hid || !usb) && <p className="warning">This browser needs WebHID and WebUSB. Open in desktop Chrome/Edge on HTTPS or localhost. No hardware commands have been sent.</p>}
      {phase === 'failed' && <p className="warning">Update stopped. Your backup is retained in Update details. The update has not been confirmed complete.</p>}
      {!busy && (phase === 'failed' || !recovery && phase === 'idle') && <p><a href={FIRMWARE_PATH + '/?recovery=1'}>{phase === 'failed' ? 'Reconnect and recover this update' : 'Recover an interrupted update'}</a></p>}
      {recovery && <p><small>If RP2 Boot is missing from the chooser, the keyboard may need its physical bootloader procedure. Reconnecting alone may not restart a partially written firmware. Contact support for your PCB’s procedure.</small></p>}
      {factoryWindows && (newBoard || recovery || phase === 'bootloader' || phase === 'failed') && phase !== 'done' &&
        <details className="support" open={error ? true : undefined}>
          <summary>Windows USB driver setup</summary>
          <p>Run this if RP2 Boot does not connect. Keep one Module in BOOTSEL and approve the Windows administrator prompt.</p>
          <button disabled={busy || !ownsPage} type="button" onClick={() => void run(async () => {
            setMessage('Waiting for Windows USB driver setup…');
            setMessage(await window.toffeeDesktop!.installUsbDriver(backup?.usbLocation ?? null));
          })}>Install Windows USB driver</button>
        </details>}
      {!factory && !busy && (phase === 'idle' || phase === 'bootloader' || phase === 'failed') &&
        <details className="support" open={phase === 'bootloader' && error ? true : undefined}>
          <summary>Windows: RP2 Boot missing or won’t connect</summary>
          <p><a href="/firmware-downloads/toffee-windows-setup-v1.exe" download>Download Toffee Windows Setup</a></p>
          <p>If RP2 Boot is missing or can’t connect, cancel the USB chooser. Leave only this keyboard plugged in and keep this tab open. Run Windows Setup and approve the administrator prompt.</p>
          <p>After setup succeeds, {phase === 'failed' ? 'open Reconnect and recover this update and select RP2 Boot when prompted.' :
            recovery ? 'click Recover keyboard again and select RP2 Boot.' : 'click Allow bootloader access again and select RP2 Boot.'}</p>
          <p><small>Setup uses the built-in Microsoft driver and does not update the keyboard. The setup app itself is unsigned, so Windows may warn or block it.</small></p>
        </details>}
      <details className="support">
        <summary>Update details &amp; saved backups</summary>
        <p>{choice?.description}</p>
        {choice?.qmkUnderglow && <p>Includes all 43 VIA underglow options.</p>}
        {target && <small>SHA-256: <code>{target.sha256}</code></small>}
        <p><small>Private keymaps/macros and original affected firmware sectors stay in this browser only. Nothing is uploaded. Backups survive reloads here; clearing site data removes them. This is not a full-device dump.</small></p>
        {!recovery && <select aria-label="Recovery backup" value={backup?.id || ''} disabled={busy || phase !== 'idle'} onChange={event => {
          const saved = backups.find(entry => entry.id === event.target.value);
          if (!saved) throw new Error('Select an existing recovery backup.');
          setBackup(saved);
        }}>
          <option value="" disabled>Select a backup</option>
          {backups.map(saved => <option key={saved.id} value={saved.id}>{new Date(saved.createdAt).toLocaleString()} · {saved.choice.name} · {saved.choice.edition && saved.choice.edition + ' · '}{saved.status}</option>)}
        </select>}
        {backup && exports && <div className="exports">
          {exports.settings && <a href={exports.settings} download="module-settings.json">Download private VIA backup</a>}
          {exports.sectors && <a href={exports.sectors} download={`original-firmware-${backup.id}.bin`}>Download original firmware sectors</a>}
        </div>}
        {factory ? target?.edition && <p><a href={'/firmware-downloads/' + target.file} download>Download {target.edition} 500 mA USB UF2</a></p> :
          <p><a href={debugBuilds ? '/firmware-downloads/debug/module-firmware-and-updater.zip' : '/firmware-downloads/module-firmware-and-updater.zip'} download>Download existing macOS recovery tools</a>. These are not needed for browser updates.</p>}
      </details>
      {phase === 'done' && <p><a href={restartUrl}>{newBoard ? 'Flash another board' : 'Start a new update'}</a></p>}
    </section>
  </Page>;
}
