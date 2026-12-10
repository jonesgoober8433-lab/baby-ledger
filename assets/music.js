// 村莊背景音樂：用瀏覽器現場合成，不載任何音檔。預設不出聲，按了按鈕才播。

// 音高用半音表示（0＝中央 C），null＝休止。每個村子的音階、速度、音色不同
const THEMES = {
  // 徽派山村：五聲音階、慢板、像古箏撥弦
  hui: {beat: .52, wave: 'triangle', decay: 1.6, notes: [0, 4, 7, 9, 7, null, 4, 2, 0, 2, 4, 7, 4, null, 2, null, 9, 12, 9, 7, 4, 7, 2, null, 4, 2, 0, -3, 0, null, null, null], bass: [-12, -17, -15, -17]},
  // 江南水鄉：流水般的笛聲
  jn: {beat: .4, wave: 'sine', decay: 1.1, notes: [7, 9, 12, 14, 12, 9, 7, null, 4, 7, 9, 12, 9, 7, 4, null, 2, 4, 7, 9, 7, 4, 2, 4, 0, null, 2, 4, 7, null, null, null], bass: [-12, -15, -19, -17]},
  // 雪山櫻花村：日式音階、音樂盒鈴聲
  sk: {beat: .46, wave: 'sine', decay: 1.9, bell: true, notes: [12, 14, 15, null, 19, 15, 14, null, 12, 14, 12, 8, 7, null, null, null, 15, 19, 20, null, 19, 15, 14, null, 15, 14, 12, 8, 12, null, null, null], bass: [-12, -16, -17, -12]},
};
export const themeOf = key => THEMES[key] ?? THEMES.hui;

let theme = 'hui', playing = false, context = null, timer = null, step = 0, nextAt = 0, out = null;

function tone(semitone, at, {wave, length, volume}) {
  const osc = context.createOscillator(), gain = context.createGain();
  osc.type = wave;
  osc.frequency.value = 261.63 * 2 ** (semitone / 12);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + .02);
  gain.gain.exponentialRampToValueAtTime(.0001, at + length);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + length);
}

function schedule() {
  // 離開城市頁（按鈕不在畫面上）就停
  if (!document.querySelector('.music')) return stop();
  const t = themeOf(theme);
  while (nextAt < context.currentTime + .6) {
    const note = t.notes[step % t.notes.length];
    if (note !== null) {
      tone(note, nextAt, {wave: t.wave, length: t.decay, volume: .16});
      if (t.bell) tone(note + 12, nextAt, {wave: 'sine', length: t.decay * .6, volume: .05});
    }
    if (step % 8 === 0) tone(t.bass[(step / 8) % t.bass.length], nextAt, {wave: 'sine', length: t.beat * 7, volume: .09});
    nextAt += t.beat;
    step += 1;
  }
}

function start() {
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (!Audio) return;
  context ??= new Audio();
  context.resume();
  out = context.createGain();
  out.connect(context.destination);
  step = 0;
  nextAt = context.currentTime + .05;
  playing = true;
  schedule();
  timer = setInterval(schedule, 200);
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
    b.textContent = playing ? '♪ 音樂開' : '♪ 音樂關';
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
  paint(button);
  button.addEventListener('click', event => { event.stopPropagation(); playing ? stop() : start(); });
  return button;
}
