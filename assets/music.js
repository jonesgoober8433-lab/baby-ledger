// 村莊背景音樂：用瀏覽器現場合成，不載任何音檔。預設不出聲，按了小圖示才播。

// 音高＝半音（0＝中央 C），'.'＝休止。每村的樂器、音階、速度、伴奏、打擊都不同
const song = (voice, beat, melody, extra) => ({voice, beat, notes: melody.split(' ').map(n => n === '.' ? null : Number(n)), bass: [-12], acc: 'bass', per: 8, drum: '', ...extra});
const THEMES = {
  hui: song('guzheng', .55, '0 4 7 9 7 . 4 2 0 2 4 7 4 . 2 . 9 12 9 7 4 7 2 . 4 2 0 -3 0 . . .', {bass: [-12, -17, -15, -17]}),
  sk: song('musicbox', .48, '12 14 15 . 19 15 14 . 12 14 12 8 7 . . . 15 19 20 . 19 15 14 . 15 14 12 8 12 . . .', {bass: [-12, -16, -17, -12]}),
  gr: song('mandolin', .19, '7 7 9 9 11 11 12 . 14 14 12 11 9 9 7 . 4 4 7 7 11 11 9 . 7 9 7 4 2 2 4 .', {acc: 'strum', per: 4, bass: [-12, -12, -17, -10], drum: 'k..h.h.'}),
  ma: song('oud', .24, '0 1 4 5 4 1 0 . 7 8 7 5 4 . 4 5 7 8 11 8 7 . 5 4 5 4 1 0 . .', {acc: 'drone', drum: 'k.hhk.h.'}),
  nl: song('organ', .34, '12 . 7 9 . 5 7 . 4 5 7 9 11 . 9 11 . 7 12 14 16 14 12 11 9 11 9 7 . 5 4 . . .', {acc: 'waltz', per: 3, bass: [-12, -12, -17, -17]}),
  no: song('strings', .95, '2 . 5 9 7 . 5 4 2 . 0 4 2 . . .', {acc: 'pad', per: 4, bass: [-10, -14, -12, -15]}),
  th: song('marimba', .21, '0 2 7 9 12 9 7 2 4 7 9 12 14 12 9 7 12 14 16 14 12 9 7 9 4 7 2 4 0 . 0 .', {per: 4, bass: [-12, -5, -8, -5], drum: 'w...w.w.'}),
  fr: song('accordion', .3, '9 12 16 15 14 12 11 . . 8 11 14 12 11 9 . . . 5 9 12 11 9 8 9 11 12 14 11 . . . . .', {acc: 'waltz', per: 3, bass: [-15, -15, -20, -17]}),
  jn: song('flute', .42, '7 9 12 14 12 9 7 . 4 7 9 12 9 7 4 . 2 4 7 9 7 4 2 4 0 . 2 4 7 . . .', {acc: 'arp', per: 8, bass: [-12, -15, -19, -17]}),
  mx: song('trumpet', .22, '4 7 12 . 12 11 12 14 11 . 7 . 5 7 11 . 11 9 11 12 7 . . . 16 14 12 11 12 . . .', {acc: 'strum', per: 3, bass: [-12, -17, -17, -12], drum: 'shhshh'}),
  kr: song('gayageum', .36, '0 . 2 5 . 7 9 . 7 5 7 . 2 . . 5 . 7 12 . 9 7 . 5 2 5 2 0 . . . .', {acc: 'drone', drum: 'k..h.hk.h...'}),
  ch: song('horn', .33, '0 4 7 12 . 7 16 . 12 14 11 7 . 5 9 12 17 . 14 12 . 11 14 7 4 . 7 12 . . . . .', {acc: 'waltz', per: 3, bass: [-12, -17, -12, -17], drum: '..b..b'}),
};
export const themeOf = key => THEMES[key] ?? THEMES.hui;

// 每種樂器＝幾個疊在一起的聲波（倍率、波形、音量）＋起音、長度、濾波、抖音
const VOICES = {
  guzheng: {parts: [[1, 'triangle', 1], [2, 'sine', .3]], len: 1.8, vol: .16, bend: .985},
  musicbox: {parts: [[2, 'sine', 1], [5.4, 'sine', .25]], len: 1.6, vol: .1},
  mandolin: {parts: [[1, 'sawtooth', 1], [1.006, 'sawtooth', .7]], len: .3, vol: .07, cut: 3200},
  oud: {parts: [[1, 'sawtooth', 1]], len: .5, vol: .12, cut: 1300, bend: .97},
  organ: {parts: [[1, 'square', .5], [2, 'sine', .6], [4, 'sine', .25]], len: .34, vol: .08, cut: 2600, hold: true},
  strings: {parts: [[1, 'sawtooth', 1], [1.005, 'sawtooth', 1], [.5, 'sine', 1]], len: 2.6, vol: .045, cut: 1100, attack: .5, hold: true},
  marimba: {parts: [[1, 'sine', 1], [4, 'sine', .3]], len: .35, vol: .2},
  accordion: {parts: [[1, 'sawtooth', 1], [1.012, 'sawtooth', 1]], len: .38, vol: .055, cut: 1900, attack: .05, hold: true},
  flute: {parts: [[1, 'sine', 1], [2, 'sine', .12]], len: .8, vol: .15, attack: .08, vibrato: 5, hold: true},
  trumpet: {parts: [[1, 'square', 1], [2, 'sawtooth', .3]], len: .24, vol: .07, cut: 2400, attack: .03, hold: true},
  gayageum: {parts: [[1, 'triangle', 1], [3, 'sine', .18]], len: 1, vol: .17, bend: 1.04, vibrato: 7},
  horn: {parts: [[1, 'triangle', 1], [2, 'triangle', .35]], len: .55, vol: .15, cut: 1500, attack: .06, hold: true},
};

let theme = 'hui', playing = false, context = null, timer = null, step = 0, nextAt = 0, out = null, noise = null;
const hz = semitone => 261.63 * 2 ** (semitone / 12);

function tone(semitone, at, voice, {len = voice.len, vol = voice.vol} = {}) {
  const gain = context.createGain(), attack = voice.attack ?? .012;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(vol, at + attack);
  if (voice.hold) gain.gain.setValueAtTime(vol, at + Math.max(attack, len * .65));
  gain.gain.exponentialRampToValueAtTime(.0001, at + len);
  let target = out;
  if (voice.cut) {
    target = context.createBiquadFilter();
    target.frequency.value = voice.cut;
    target.connect(out);
  }
  gain.connect(target);
  for (const [ratio, wave, level] of voice.parts) {
    const osc = context.createOscillator(), mix = context.createGain(), f = hz(semitone) * ratio;
    osc.type = wave;
    osc.frequency.setValueAtTime(voice.bend ? f / voice.bend : f, at);
    if (voice.bend) osc.frequency.exponentialRampToValueAtTime(f, at + .12);
    if (voice.vibrato) {
      const lfo = context.createOscillator(), depth = context.createGain();
      lfo.frequency.value = voice.vibrato;
      depth.gain.value = f * .008;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(at);
      lfo.stop(at + len);
    }
    mix.gain.value = level;
    osc.connect(mix).connect(gain);
    osc.start(at);
    osc.stop(at + len);
  }
}

/** 打擊：k 低鼓、h 手拍、w 木魚、s 沙鈴、b 牛鈴 */
function hit(kind, at) {
  if (kind === 'k') return tone(-24, at, {parts: [[1, 'sine', 1]], len: .25, vol: .22, bend: 1.8});
  if (kind === 'w') return tone(19, at, {parts: [[1, 'triangle', 1]], len: .07, vol: .12});
  if (kind === 'b') return tone(8, at, {parts: [[1, 'square', 1], [1.48, 'square', .8]], len: .3, vol: .035, cut: 2200});
  const source = context.createBufferSource(), gain = context.createGain(), filter = context.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = kind === 's' ? 6000 : 2200;
  gain.gain.setValueAtTime(kind === 's' ? .06 : .09, at);
  gain.gain.exponentialRampToValueAtTime(.0001, at + .07);
  source.buffer = noise;
  source.connect(filter).connect(gain).connect(out);
  source.start(at);
}

function backing(t, at) {
  const inBar = step % t.per, root = t.bass[Math.floor(step / t.per) % t.bass.length];
  const soft = {parts: [[1, 'triangle', 1]], len: t.beat * 1.5, vol: .08};
  if (t.acc === 'bass' && inBar === 0) tone(root, at, soft, {len: t.beat * t.per * .9});
  if (t.acc === 'drone' && step % 16 === 0) for (const n of [-24, -17]) tone(n, at, {parts: [[1, 'sawtooth', 1]], len: t.beat * 16, vol: .035, cut: 500, attack: .4, hold: true});
  if (t.acc === 'waltz') {
    if (inBar === 0) tone(root, at, soft, {len: t.beat * 1.2, vol: .13});
    else for (const n of [root + 12, root + 19]) tone(n, at, soft, {len: t.beat * .5, vol: .04});
  }
  if (t.acc === 'strum') {
    if (inBar === 0) tone(root, at, soft, {len: t.beat * 2, vol: .13});
    if (inBar === 2) [12, 16, 19].forEach((n, i) => tone(root + n, at + i * .012, soft, {len: t.beat, vol: .035}));
  }
  if (t.acc === 'arp') tone(root + [0, 7, 12, 16, 19, 16, 12, 7][inBar], at, soft, {len: t.beat * 2, vol: .05});
  if (t.acc === 'pad' && inBar === 0) for (const n of [0, 7, 15]) tone(root + n, at, VOICES.strings, {len: t.beat * t.per, vol: .02});
}

function schedule() {
  // 離開城市頁（按鈕不在畫面上）就停
  if (!document.querySelector('.music')) return stop();
  const t = themeOf(theme);
  while (nextAt < context.currentTime + .6) {
    const note = t.notes[step % t.notes.length];
    if (note !== null) tone(note, nextAt, VOICES[t.voice]);
    backing(t, nextAt);
    const drum = t.drum[step % (t.drum.length || 1)];
    if (drum && drum !== '.') hit(drum, nextAt);
    nextAt += t.beat;
    step += 1;
  }
}

function start() {
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (!Audio) return;
  context ??= new Audio();
  context.resume();
  if (!noise) {
    noise = context.createBuffer(1, context.sampleRate * .1, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  out = context.createGain();
  out.connect(context.destination);
  step = 0;
  nextAt = context.currentTime + .05;
  playing = true;
  schedule();
  if (playing) timer = setInterval(schedule, 200);
  document.addEventListener('visibilitychange', onHide);
  paint();
}

function stop() {
  playing = false;
  clearInterval(timer);
  out?.disconnect();
  out = null;
  document.removeEventListener('visibilitychange', onHide);
  paint();
}

const onHide = () => { if (document.hidden) stop(); };

function paint(button) {
  for (const b of button ? [button] : document.querySelectorAll('.music')) {
    b.setAttribute('aria-pressed', String(playing));
    b.setAttribute('aria-label', playing ? '關掉音樂' : '播放音樂');
  }
}

/** 換成哪一村的曲子；回傳原本那個，方便關掉大圖時換回來 */
export function setTheme(key) {
  const before = theme;
  theme = key;
  if (before !== key && playing) { stop(); start(); }
  return before;
}

export function musicButton() {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'music';
  button.textContent = '♪';
  paint(button);
  button.addEventListener('click', event => { event.stopPropagation(); playing ? stop() : start(); });
  return button;
}
