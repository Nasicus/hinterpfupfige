const KEY = 'hp:sound'; // '0': muted
let ctx: AudioContext | undefined;

export const isSoundOn = () => localStorage.getItem(KEY) !== '0';
export const setSoundOn = (on: boolean) => localStorage.setItem(KEY, on ? '1' : '0');

// iOS only lets audio start inside a user gesture: call this from one
export function unlockAudio() {
  if (!isSoundOn()) return;
  ctx ??= new AudioContext();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

// skipped until unlocked: a suspended context would queue the beeps and play them all at once on the first tap
export function playBeep(freq: number, secs = 0.12) {
  if (!isSoundOn() || ctx?.state !== 'running') return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + secs);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + secs);
}
