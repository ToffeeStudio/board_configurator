// Halo Stage lighting: the picker's zone colour, and the shared store against the emulated Module. No hardware.
import {expect, test} from 'bun:test';
import {zoneHex} from '../src/utils/toffee_studio/lighting-look';

test('zone colours use the board hue (red at 0, clockwise) and saturation at full value', () => {
  expect(zoneHex(0, 255)).toBe('#ff0000');
  expect(zoneHex(85, 255)).toBe('#00ff00');
  expect(zoneHex(170, 255)).toBe('#0000ff');
  expect(zoneHex(123, 0)).toBe('#ffffff');
});

test('the store loads all three zones and sends each edit to the board', async () => {
  // Own process: other suites mock modules that the full store imports.
  const child = Bun.spawn([process.execPath, 'tests/halo-lighting-store-fixture.ts'], {stdout: 'pipe', stderr: 'pipe'});
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited,
  ]);
  expect({stdout, stderr, code}).toMatchObject({code: 0});
  expect(stdout).toContain('HALO STORE PASS');
});
