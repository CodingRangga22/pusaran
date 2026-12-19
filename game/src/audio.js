// Sound, synthesised with Web Audio (no files): engine and prop, wind over the airframe,
// the stall horn, the smoke generator's hiss and the crowd. Starts on the first input.

export function createAudio() {
  return { ctx: null, muted: false, nodes: null };
}

function noiseBuffer(ac) {
  const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = buf.getChannelData(0);
  let s = 12345;
  for (let i = 0; i < d.length; i++) {
    s = (s * 1103515245 + 12345) >>> 0;
    d[i] = (s / 4294967296) * 2 - 1;
  }
  return buf;
}

/** Build the graph on the first user gesture (browsers block audio before one). */
export function startAudio(a) {
  if (a.ctx || typeof AudioContext === 'undefined') return;
  const ac = new AudioContext();
  const master = ac.createGain();
  master.gain.value = a.muted ? 0 : 0.5;
  master.connect(ac.destination);
  const noise = noiseBuffer(ac);
  const loopNoise = () => { const n = ac.createBufferSource(); n.buffer = noise; n.loop = true; n.start(); return n; };

  const engine = ac.createOscillator(); engine.type = 'sawtooth';
  const engine2 = ac.createOscillator(); engine2.type = 'square';
  const engLp = ac.createBiquadFilter(); engLp.type = 'lowpass'; engLp.frequency.value = 600;
  const engGain = ac.createGain(); engGain.gain.value = 0.0;
  engine.connect(engLp); engine2.connect(engLp); engLp.connect(engGain); engGain.connect(master);
  engine.start(); engine2.start();

  const wind = loopNoise();
  const windBp = ac.createBiquadFilter(); windBp.type = 'bandpass'; windBp.frequency.value = 800; windBp.Q.value = 0.6;
  const windGain = ac.createGain(); windGain.gain.value = 0;
  wind.connect(windBp); windBp.connect(windGain); windGain.connect(master);

  const horn = ac.createOscillator(); horn.type = 'square'; horn.frequency.value = 430;
  const hornGain = ac.createGain(); hornGain.gain.value = 0;
  horn.connect(hornGain); hornGain.connect(master); horn.start();

  const hiss = loopNoise();
  const hissHp = ac.createBiquadFilter(); hissHp.type = 'highpass'; hissHp.frequency.value = 3000;
  const hissGain = ac.createGain(); hissGain.gain.value = 0;
  hiss.connect(hissHp); hissHp.connect(hissGain); hissGain.connect(master);

  const crowd = loopNoise();
  const crowdBp = ac.createBiquadFilter(); crowdBp.type = 'bandpass'; crowdBp.frequency.value = 1400; crowdBp.Q.value = 0.8;
  const crowdGain = ac.createGain(); crowdGain.gain.value = 0;
  crowd.connect(crowdBp); crowdBp.connect(crowdGain); crowdGain.connect(master);

  a.ctx = ac;
  a.nodes = { master, engine, engine2, engLp, engGain, windBp, windGain, hornGain, hissGain, crowdGain };
}

export function setMuted(a, muted) {
  a.muted = muted;
  if (a.nodes) a.nodes.master.gain.setTargetAtTime(muted ? 0 : 0.5, a.ctx.currentTime, 0.05);
}

/** Feed the current flight state into the sound. */
export function updateAudio(a, run, active) {
  if (!a.nodes) return;
  const n = a.nodes, t = a.ctx.currentTime;
  const f = run?.flight;
  if (!f || !active) {
    for (const g of [n.engGain, n.windGain, n.hornGain, n.hissGain]) g.gain.setTargetAtTime(0, t, 0.2);
    n.crowdGain.gain.setTargetAtTime(0, t, 0.5);
    return;
  }
  const rpm = run.use.fuel > 0 ? 700 + 2000 * f.throttle * run.damage.health.engine : 0;
  n.engine.frequency.setTargetAtTime(rpm / 60 * 3, t, 0.08);
  n.engine2.frequency.setTargetAtTime(rpm / 60 * 1.5 + 1.3, t, 0.08);
  n.engLp.frequency.setTargetAtTime(350 + f.throttle * 900, t, 0.1);
  n.engGain.gain.setTargetAtTime(rpm > 0 ? 0.05 + 0.08 * f.throttle : 0, t, 0.1);
  n.windGain.gain.setTargetAtTime(Math.min(0.22, (f.airspeed / 110) ** 2 * 0.25), t, 0.1);
  n.windBp.frequency.setTargetAtTime(400 + f.airspeed * 12, t, 0.1);
  const stallNear = f.stalled || (Math.abs(f.alpha) > f.plane.stallAlpha * 0.88 && !f.onGround);
  n.hornGain.gain.setTargetAtTime(stallNear ? 0.05 : 0, t, 0.02);
  n.hissGain.gain.setTargetAtTime(run.smokeOn ? 0.025 : 0, t, 0.05);
  const cheer = run.lastResultAt !== undefined && run.t - run.lastResultAt < 4 ? 0.06 * (run.results[run.results.length - 1]?.final ?? 0) / 10 : 0.008;
  n.crowdGain.gain.setTargetAtTime(cheer, t, 0.4);
}
