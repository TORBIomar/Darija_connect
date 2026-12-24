export default async function globalTeardown(): Promise<void> {
  const holder = globalThis as { __DATABASE__?: { stop(): Promise<void> } };
  await holder.__DATABASE__?.stop();
}
