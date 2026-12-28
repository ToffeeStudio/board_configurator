import {HID} from '../shims/node-hid';
import {usbDetect} from '../shims/usb-detection';
import type {Device, WebVIADevice} from '../types/types';

export {HID} from '../shims/node-hid';
export {usbDetect} from '../shims/usb-detection';

export async function scanDevices(
  forceRequest: boolean,
): Promise<WebVIADevice[]> {
  return HID.devices(forceRequest);
}

export function initAndConnectDevice({path}: Pick<Device, 'path'>) {
  return new HID.HID(path);
}

export function startMonitoring() {
  usbDetect.startMonitoring();
}
