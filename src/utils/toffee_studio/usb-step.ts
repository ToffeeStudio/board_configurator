export async function usbStep<T>(operation: Promise<T>, name: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  try {
    return await Promise.race([operation, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`USB ${name} timed out. Reconnect before recovery.`)), 8000);
    })]);
  } finally {clearTimeout(timer!);}
}
