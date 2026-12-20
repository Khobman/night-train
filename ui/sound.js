// Ambient train sound, made with Web Audio so the app ships no audio files:
// a low rumble plus the "clack-clack ... clack-clack" of wheels over rail joints.

let ctx = null;
let master = null;
let timer = null;

function noiseBuffer(ctx, seconds) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    // Brown noise: warm and soft, no hiss.
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  return buf;
}

function clack(time, strength) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, 0.12);
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 900 + Math.random() * 200;
  band.Q.value = 1.4;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(0.9 * strength, time + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
  src.connect(band).connect(gain).connect(master);
  src.start(time);
  src.stop(time + 0.13);
}

export function startSound() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain();
  master.gain.value = 0;
  master.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 1.5);
  master.connect(ctx.destination);

  const rumble = ctx.createBufferSource();
  rumble.buffer = noiseBuffer(ctx, 4);
  rumble.loop = true;
  const low = ctx.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.value = 160;
  const rGain = ctx.createGain();
  rGain.gain.value = 0.5;
  rumble.connect(low).connect(rGain).connect(master);
  rumble.start();

  // One rail joint every ~1.4 s: two bogies pass it, each with two axles.
  let next = ctx.currentTime + 0.3;
  const schedule = () => {
    while (next < ctx.currentTime + 1.5) {
      clack(next, 0.7);
      clack(next + 0.11, 0.55);
      clack(next + 0.62, 0.6);
      clack(next + 0.73, 0.45);
      next += 1.4 + (Math.random() - 0.5) * 0.05;
    }
  };
  schedule();
  timer = setInterval(schedule, 500);
}

export function stopSound() {
  if (!ctx) return;
  const c = ctx;
  clearInterval(timer);
  master.gain.cancelScheduledValues(c.currentTime);
  master.gain.setValueAtTime(master.gain.value, c.currentTime);
  master.gain.linearRampToValueAtTime(0, c.currentTime + 0.8);
  setTimeout(() => c.close(), 900);
  ctx = null;
}
