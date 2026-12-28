import type {
  AuthorizedDevice,
  ConnectedDevice,
  WebVIADevice,
} from '../types/types';

const filterHIDDevices = (devices: HIDDevice[]) =>
  devices.filter((device) =>
    device.collections?.some(
      (collection) =>
        collection.usage === 0x61 && collection.usagePage === 0xff60,
    ),
  );

const getVIAPathIdentifier = () =>
  (self.crypto && self.crypto.randomUUID && self.crypto.randomUUID()) ||
  `via-path:${Math.random()}`;

const tagDevice = (device: HIDDevice): WebVIADevice => {
  // This is super important in order to have a stable way to identify the same device
  // that was already scanned. It's a bit hacky but https://github.com/WICG/webhid/issues/7
  // ¯\_(ツ)_/¯
  const path = (device as any).__path || getVIAPathIdentifier();
  (device as any).__path = path;
  const HIDDevice = {
    _device: device,
    usage: 0x61,
    usagePage: 0xff60,
    interface: 0x0001,
    vendorId: device.vendorId ?? -1,
    productId: device.productId ?? -1,
    path,
    productName: device.productName,
  };
  return (ExtendedHID._cache[path] = HIDDevice);
};

// Attempt to forget device
export const tryForgetDevice = (device: ConnectedDevice | AuthorizedDevice) => {
  const cachedDevice = ExtendedHID._cache[device.path];
  if (cachedDevice) {
    return cachedDevice._device.forget();
  }
};

const ExtendedHID = {
  _cache: {} as {[key: string]: WebVIADevice},
  requestDevice: async () => {
    const requestedDevice = await navigator.hid.requestDevice({
      filters: [
        {
          usagePage: 0xff60,
          usage: 0x61,
        },
      ],
    });
    requestedDevice.forEach(tagDevice);
    return requestedDevice[0];
  },
  getFilteredDevices: async () => {
    try {
      const hidDevices = filterHIDDevices(await navigator.hid.getDevices());
      return hidDevices;
    } catch (e) {
      return [];
    }
  },
  devices: async (requestAuthorize = false) => {
    let devices = await ExtendedHID.getFilteredDevices();
    // TODO: This is a hack to avoid spamming the requestDevices popup
    if (devices.length === 0 || requestAuthorize) {
      try {
        await ExtendedHID.requestDevice();
      } catch (e) {
        // The request seems to fail when the last authorized device is disconnected.
        return [];
      }
      devices = await ExtendedHID.getFilteredDevices();
    }
    return devices.map(tagDevice);
  },
  HID: class HID {
    readonly _hidDevice: WebVIADevice;
    readonly interface: number;
    readonly vendorId: number;
    readonly productId: number;
    readonly productName: string;
    readonly path: string;
    readonly openPromise: Promise<void>;

    constructor(path: string) {
      const cached = ExtendedHID._cache[path];
      if (!cached) throw new Error('Missing hid device in cache');
      this._hidDevice = cached;
      this.vendorId = cached.vendorId;
      this.productId = cached.productId;
      this.path = cached.path;
      this.interface = cached.interface;
      this.productName = cached.productName;
      this.openPromise = cached._device.opened ? Promise.resolve() : cached._device.open();
    }

    // KeyboardAPI serialises commands per device. Other VIA clients can still
    // produce reports, so listen only during this request and match its full echo.
    async exchange(request: number[]): Promise<Uint8Array> {
      await this.openPromise;
      const device = this._hidDevice._device;
      const packet = new Uint8Array(32);
      packet.set(request);
      let ignored = 0;
      let listener: (event: HIDInputReportEvent) => void;
      let timer: ReturnType<typeof setTimeout>;
      const reply = new Promise<Uint8Array>((resolve) => {
        listener = ({device: source, reportId, data}) => {
          if (source !== device || reportId !== 0 || data.byteLength !== packet.length) return;
          const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
          if (!request.every((value, index) => bytes[index] === value)) {
            ignored++;
            return;
          }
          resolve(bytes.slice());
        };
        device.addEventListener('inputreport', listener);
      });
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(
          `VIA command ${request[0]} timed out after 1500 ms. Close other keyboard tools and reconnect.`,
        )), 1500);
      });
      try {
        // An input report can arrive before sendReport resolves. Never retry a write.
        const [, response] = await Promise.race([
          Promise.all([device.sendReport(0, packet), reply]),
          deadline,
        ]);
        return response;
      } finally {
        clearTimeout(timer!);
        device.removeEventListener('inputreport', listener!);
        if (ignored) console.debug('VIA ignored unrelated reports', {command: request[0], ignored});
      }
    }
  },
};

export const HID = ExtendedHID;
