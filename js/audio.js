/*
 * Procedural car audio built on the Web Audio API — no sound files.
 *
 * Engine: two detuned oscillators using a custom combustion-pulse waveform
 * (rich harmonics) + a sub-octave square, run through a throttle/rev-driven
 * lowpass and two FIXED formant resonances that give the engine a constant
 * "voice" (they don't slide with pitch). RPM-dependent lumpiness makes idle
 * chuggy and high revs smooth, plus band-limited combustion noise. Each gear
 * has its own frequency band; the pitch climbs through the band as the revs
 * rise. A quiet exhaust pulse layer follows the sub-octave. In steady fifth
 * the resonances and detuned voice ease back without changing the pitch.
 *
 * Tyre screech: looped white noise through two parallel bandpass filters
 * with an LFO wobble — used both for drifting and for hard braking.
 */
function audioModule() {
  // [min Hz, max Hz] per gear index: R, N, 1, 2, 3, 4, 5.
  // 回転数を上げると音階が上がり、ギアを上げると音域ごと上がる。
  // 隣接ギアは「前のギアの真ん中の回転域の音階 = 次のギアの低い回転域の音階」
  // となるよう連鎖させる (fLow[n+1] = fMid[n])。
  //   1: 40-95  (かなり低く)   mid 67.5
  //   2: 67.5-147.5            mid 107.5
  //   3: 107.5-217.5           mid 162.5
  //   4: 162.5-312.5
  //   5: 162.5-312.5 (4速と同じ音域)
  const FREQS = (() => {
    const widths = [55, 80, 110, 150];        // 1速〜4速の音域幅
    let lo = 40;
    const bands = [];
    for (const w of widths) {
      bands.push([lo, lo + w]);
      lo += w / 2;                            // 次のギアは真ん中の音から始まる
    }
    const driveBands = [...bands, [...bands[3]]]; // 5速は4速の音をそのまま使う
    return [bands[0], bands[0], ...driveBands];   // R と N は1速と同じ低い音域
  })();

  let ctx = null;
  let master, engGain, filt, osc1, osc2, oscSub;
  let engNoiseGain, engNoiseFilter, screechGain, bp1, bp2;
  let muted = false;
  let volume = 0.9;          // マスター音量(音楽モードのスライダーから調節)
  let engineMuted = false;   // エンジン系のみ消す(ドリフト音は残す)
  let formant1, formant2, mainVoice, subGain, secondVoice, exhaust, exhaustRate, exhaustGain;
  // 前進時の低域は低いギアほど太く、高いギアほど軽くする。
  const GEAR_BODY = [1, 1, 1, 0.91, 0.81, 0.70, 0.60];
  let intakeGain, shiftAge = 1;
  let header, headerGain, highLoad = 0;
  let lastGear = -1, lastRpm = 0, acceleration = 0, cruise = 0;
  let rpmSmooth = 0;
  let roughPhase = 0;
  let revN = 0;              // free-rev state for neutral
  // ギアごとの重ね音(別トラック)。既存のエンジン音へ重ねて鳴らす。
  // 音量はエンジン音とは別建てで、setGearToneVolume から変えられる。
  // 変調は周波数変調。depth が振れ幅(Hz)、rate が揺れる速さ(Hz)。
  // アクセルON/OFFで波形とローパスが変わる。踏むと三角波を8000Hzで開いて
  // 鋭く、離すと鋸波を220Hzで切って籠もった音にする。
  // 周波数と変調量はギアごと、波形・ローパス・変調速度は全ギア共通。
  // 添字は player.gear と同じ (0=R 1=N 2=1速 3=2速 4=3速 5=4速 6=5速)。
  const GEAR_TONES = {
    0: { freq: 60, depth: 55 },    // R
    1: { freq: 40, depth: 50 },    // N
    2: { freq: 60, depth: 56 },    // 1速
    3: { freq: 75, depth: 63 },    // 2速
    4: { freq: 90, depth: 72 },    // 3速
    5: { freq: 105, depth: 81 },   // 4速
    6: { freq: 120, depth: 95 },   // 5速
  };
  const GEAR_TONE_ON_WAVE = 'triangle';
  const GEAR_TONE_OFF_WAVE = 'sawtooth';
  const GEAR_TONE_ON_LPF = 8000;
  const GEAR_TONE_OFF_LPF = 220;
  const GEAR_TONE_MOD_RATE = 20;
  // これより遅ければ「止まっている」とみなす(m/s)。約1.8km/h。
  // 完全な 0 だけを見ると、わずかな転がりで音が行き来してしまう。
  const IDLE_SPEED = 0.5;
  // アクセルオフの余韻。振幅を脈打たせて「ババババババ…」と鳴らす。
  // 離した瞬間から鳴らす。頭の一発が大きくなりすぎないよう、ローパスは
  // なめらかにではなく即座に落とす(落ちきる前の開いたフィルタを鋸波が
  // 通り抜けると、そこだけ明るく大きくなるため)。
  // 脈は HOLD の間 BOOST の大きさで続き、そこから FADE 秒かけて FLOOR まで
  // 落として、あとはアクセルを踏むまで FLOOR で鳴り続ける。0 までは落とさない。
  const GEAR_TONE_OFF_PULSE_RATE = 14;   // 脈の速さ(Hz)
  const GEAR_TONE_OFF_HOLD = 2.2;        // 大きいまま脈が続く秒数
  const GEAR_TONE_OFF_FADE = 0.5;        // 落としていく秒数
  const GEAR_TONE_OFF_BOOST = 0.8;       // 脈の大きさ
  const GEAR_TONE_OFF_FLOOR = 0.5;       // 落ち着く先の大きさ
  const GEAR_TONE_OFF_ATTACK = 0.02;     // 鳴り始めの立ち上がり(クリック防止)
  let toneOsc, toneModOsc, toneModGain, toneFilt, toneGain;
  let toneAmGain, tonePulseGain, tonePulseOsc = null;
  let gearToneVolume = 0.125;  // 重ね音の音量(アクセルON/OFF共通)
  let gearToneNow = null;      // 今あてているギア(切り替え時だけ設定し直す)
  let gearToneThrottle = null; // 直前のアクセル状態(離した瞬間を見るため)

  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);

    // ----- engine -----
    engGain = ctx.createGain();
    engGain.gain.value = 0;

    // 燃焼パルス列に近いリッチな倍音の波形(単純なのこぎりより自然な唸り)。
    const N = 30, wr = new Float32Array(N), wi = new Float32Array(N);
    for (let n = 1; n < N; n++) {
      let a = 1 / n;
      if (n > 6) a *= Math.pow(0.82, n - 6);   // 高次倍音はさらに減衰
      if (n % 2 === 1) a *= 1.12;               // 奇数倍音をやや強調(荒々しさ)
      wi[n] = a;
    }
    const engWave = ctx.createPeriodicWave(wr, wi);

    filt = ctx.createBiquadFilter();            // スロットル/回転で開く明るさ制御
    filt.type = 'lowpass';
    filt.frequency.value = 500;
    filt.Q.value = 0.8;

    // 固定フォルマント(回転で動かない共鳴)= エンジン固有の「声色」。
    formant1 = ctx.createBiquadFilter();
    formant1.type = 'peaking';
    formant1.frequency.value = 480; formant1.Q.value = 1.4; formant1.gain.value = 6;
    formant2 = ctx.createBiquadFilter();
    formant2.type = 'peaking';
    formant2.frequency.value = 1300; formant2.Q.value = 1.1; formant2.gain.value = 4.5;

    osc1 = ctx.createOscillator();
    osc1.setPeriodicWave(engWave);
    osc2 = ctx.createOscillator();
    osc2.setPeriodicWave(engWave);
    osc2.detune.value = 11;              // slight detune = engine roughness
    oscSub = ctx.createOscillator();
    oscSub.type = 'square';
    subGain = ctx.createGain();
    subGain.gain.value = 0.4;

    mainVoice = ctx.createGain();
    osc1.connect(mainVoice).connect(filt);
    secondVoice = ctx.createGain();
    osc2.connect(secondVoice).connect(filt);
    oscSub.connect(subGain);
    subGain.connect(filt);
    filt.connect(formant1);
    formant1.connect(formant2);
    formant2.connect(engGain);
    engGain.connect(master);
    osc1.start(); osc2.start(); oscSub.start();

    // 2回転で4回着火。気筒ごとの圧力差と燃焼ごとのばらつきを分ける。
    // ループ末尾の減衰分は先頭に加算し、継ぎ目のクリックを防ぐ。
    const step = Math.round(ctx.sampleRate / 150);
    const bufPulse = ctx.createBuffer(1, 512 * step, ctx.sampleRate);
    exhaustRate = ctx.sampleRate / step;
    const wave = bufPulse.getChannelData(0);
    const strength = [1, 0.72, 0.92, 0.8], delay = [0, 0.025, -0.009, 0.014];
    // 既存の燃焼・タイヤノイズと乱数列を共有しない。
    let seed = 512;
    const vary = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let n = 0; n < 512; n++) {
      const amp = strength[n % 4] * (0.74 + vary() * 0.52);
      const pos = Math.round(step * (n + delay[n % 4] + (vary()-0.5)*0.038));
      const decay = 4.3 + vary()*1.3;
      for (let k = 0; k < step*2; k++) {
        const u = k/step;
        const pressure = (1-Math.exp(-48*u))*Math.exp(-decay*u);
        const reflection = Math.sin(2*Math.PI*u*1.35)*Math.exp(-3*u);
        wave[(pos+k+wave.length)%wave.length] += amp*(pressure+0.36*reflection);
      }
    }
    exhaust = ctx.createBufferSource();
    exhaust.buffer = bufPulse;
    exhaust.loop = true;
    exhaust.playbackRate.value = 20/exhaustRate;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 36; hp.Q.value = -3;
    // 元の音を主役にし、排気の低域だけを同じ音量・ミュート系統に重ねる。
    const exhaustLP = ctx.createBiquadFilter();
    exhaustLP.type = 'lowpass'; exhaustLP.frequency.value = 440; exhaustLP.Q.value = -3;
    exhaustGain = ctx.createGain();
    exhaustGain.gain.value = 0;
    exhaust.connect(hp).connect(exhaustLP).connect(exhaustGain).connect(engGain);
    // 排気と同じ着火タイミングで吸気管の共鳴を励起する。
    // 連続したホワイトノイズは足さず、加速したときだけ開く。
    const intake = ctx.createBiquadFilter();
    intake.type = 'bandpass';
    intake.frequency.value = 510;
    intake.Q.value = 1.35;
    intakeGain = ctx.createGain();
    intakeGain.gain.value = 0;
    exhaust.connect(intake).connect(intakeGain).connect(engGain);
    exhaust.start();

    // 5速高負荷用。気筒ごとに集合管までの距離が異なる排気パルス。
    // 着火の間隔の小さな変化を積み上げ、同じ位相の笛音が続くのを避ける。
    // ループの長さは最高回転でも26秒以上。末尾は先頭へ折り返す。
    const events = 4096;
    const pipeBuffer = ctx.createBuffer(1, events * step, ctx.sampleRate);
    const pipe = pipeBuffer.getChannelData(0);
    const gaps = new Float32Array(events);
    let total = 0, drift = 0;
    for (let i = 0; i < events; i++) {
      drift = 0.94 * drift + 0.009 * (vary() - 0.5);
      gaps[i] = 1 + drift + 0.05 * (vary() - 0.5);
      total += gaps[i];
    }
    const arrival = [0, 0.105, -0.028, 0.075];
    // 圧力波と管内の反射を一度だけ計算。走行中は再生速度を回転に同期。
    const impulse = new Float32Array(step * 2);
    for (let k = 0; k < impulse.length; k++) {
      const u = k / step;
      impulse[k] = (1 - Math.exp(-64*u)) * Math.exp(-6*u);
    }
    let position = 0;
    for (let i = 0; i < events; i++) {
      const start = Math.round(position + step * (arrival[i%4] + 0.035 * (vary()-0.5)));
      const pressure = strength[i%4] * (0.68 + 0.64 * vary());
      const echo = Math.round(step * (0.48 + 0.08 * vary()));
      for (let k = 0; k < impulse.length; k++) {
        const j = start + k + pipe.length;
        pipe[j % pipe.length] += pressure * impulse[k];
        pipe[(j+echo) % pipe.length] -= pressure * 0.63 * impulse[k];
      }
      position += gaps[i] * pipe.length / total;
    }
    header = ctx.createBufferSource();
    header.buffer = pipeBuffer;
    header.loop = true;
    header.playbackRate.value = 20 / exhaustRate;
    const pipeHP = ctx.createBiquadFilter(), pipeLP = ctx.createBiquadFilter();
    pipeHP.type = 'highpass'; pipeHP.frequency.value = 265; pipeHP.Q.value = -3;
    pipeLP.type = 'lowpass'; pipeLP.frequency.value = 1280; pipeLP.Q.value = -4;
    headerGain = ctx.createGain(); headerGain.gain.value = 0;
    header.connect(pipeHP).connect(pipeLP).connect(headerGain).connect(engGain);
    header.start();

    // ----- tyre screech -----
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    // 4速・5速では燃焼のザラつきとして、この帯域ノイズを強める。
    engNoiseFilter = ctx.createBiquadFilter();
    engNoiseFilter.type = 'bandpass';
    engNoiseFilter.frequency.value = 260;
    engNoiseFilter.Q.value = 0.7;
    engNoiseGain = ctx.createGain();
    engNoiseGain.gain.value = 0;
    noise.connect(engNoiseFilter);
    engNoiseFilter.connect(engNoiseGain);
    engNoiseGain.connect(master);

    bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.value = 800;
    bp1.Q.value = 6;
    bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.value = 1500;
    bp2.Q.value = 9;
    screechGain = ctx.createGain();
    screechGain.gain.value = 0;

    noise.connect(bp1);
    noise.connect(bp2);
    bp1.connect(screechGain);
    bp2.connect(screechGain);
    screechGain.connect(master);
    noise.start();

    // ----- ギアごとの重ね音(別トラック) -----
    toneOsc = ctx.createOscillator();
    toneOsc.type = 'sine';
    toneModOsc = ctx.createOscillator();
    toneModOsc.type = 'sine';
    toneModGain = ctx.createGain();
    toneModOsc.connect(toneModGain);
    toneModGain.connect(toneOsc.frequency);      // 周波数変調
    toneFilt = ctx.createBiquadFilter();
    toneFilt.type = 'lowpass';
    // 振幅変調の段。踏んでいる間は 1 で素通し、アクセルオフの余韻のときだけ
    // 脈と減衰をここに書き込む。トラック全体の音量(toneGain)とは別段にして、
    // setGearToneVolume と余韻のエンベロープが干渉しないようにする。
    toneAmGain = ctx.createGain();
    toneAmGain.gain.value = 1;
    tonePulseGain = ctx.createGain();
    tonePulseGain.gain.value = 0;
    tonePulseGain.connect(toneAmGain.gain);
    toneGain = ctx.createGain();
    toneGain.gain.value = 0;
    toneOsc.connect(toneFilt);
    toneFilt.connect(toneAmGain);
    toneAmGain.connect(toneGain);
    toneGain.connect(master);
    toneOsc.start(); toneModOsc.start();

    // wobble so the screech "sings" instead of hissing statically
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 9;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 70;
    lfo.connect(lfoGain);
    lfoGain.connect(bp1.frequency);
    lfo.start();
  }

  // Browsers block audio until a user gesture — call this from input handlers.
  let silenced = false;   // silence() で止めた(次の操作まで鳴らさない)
  let lastResumeTry = 0, lastCtxTime = -1, stallSince = 0, audioRestarts = 0;   // 音が止まったときの立て直し(update)
  function unlock() {
    silenced = false;
    if (!ctx) {
      try { init(); } catch (e) { console.warn('WebAudio unavailable:', e); return; }
    }
    if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});   // 'interrupted' からも戻す
    loadGearSound();
  }

  // ------------------------------------------------------ シフトチェンジ音 ----
  // sound/gear.m4a の頭1秒だけを鳴らす。エンジン音とは別系統で master へ直結する
  // ので、重なって鳴ってよい。ファイルが無い間は何も鳴らさずそのまま走る。
  const GEAR_SOUND_URL = 'sound/gear.m4a';
  const GEAR_SOUND_SECONDS = 1;
  const GEAR_SOUND_VOLUME = 0.2125;   // 0.85 の1/4
  let gearBuffer = null;
  let gearLoading = null;
  let gearLoadFailed = false;
  let gearShiftSounds = 0;

  function loadGearSound() {
    if (!ctx || gearBuffer || gearLoading || gearLoadFailed) return;
    gearLoading = fetch(GEAR_SOUND_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`${response.status} ${GEAR_SOUND_URL}`);
        return response.arrayBuffer();
      })
      .then((raw) => ctx.decodeAudioData(raw))
      .then((buffer) => { gearBuffer = buffer; })
      .catch((error) => {
        // 音源は後から用意される。無い間は黙って鳴らさない(毎回試さない)。
        gearLoadFailed = true;
        console.info(`${GEAR_SOUND_URL} が読めないのでシフト音は鳴らしません:`, error.message);
      })
      .finally(() => { gearLoading = null; });
  }

  // シフトアップ/ダウンのたびに呼ぶ。鳴らせた時だけ true。
  function playGearShift() {
    if (!ctx || ctx.state !== 'running' || muted) return false;
    if (!gearBuffer) { loadGearSound(); return false; }
    const t = ctx.currentTime;
    const length = Math.min(GEAR_SOUND_SECONDS, gearBuffer.duration);
    const src = ctx.createBufferSource();
    src.buffer = gearBuffer;
    const gain = ctx.createGain();
    // 1秒で切るので、終わり際だけ短く落としてプツッという切れ目を防ぐ。
    gain.gain.setValueAtTime(GEAR_SOUND_VOLUME, t);
    gain.gain.setValueAtTime(GEAR_SOUND_VOLUME, t + Math.max(0, length - 0.03));
    gain.gain.linearRampToValueAtTime(0, t + length);
    src.connect(gain);
    gain.connect(master);
    src.start(t, 0, length);
    src.onended = () => {
      try { src.disconnect(); gain.disconnect(); } catch (_) { /* 済 */ }
    };
    gearShiftSounds++;
    return true;
  }

  // ---------------------------------------------------- 車内音(mp3ループ) ----
  // HTMLAudioElement の loop=true は MP3 先頭のエンコーダ遅延(この素材は約23ms)を
  // 毎周そのまま鳴らすため、継ぎ目でぶつっと途切れる。ここでは自前でデコードし、
  // 末尾を先頭へ等パワークロスフェードで畳み込んだ「継ぎ目のないバッファ」を作って
  // AudioBufferSourceNode.loop で回す。ループ位置はサンプル単位で連続する。
  // クロスフェード長。0.25秒でも段差は消えるが、0.5秒だと継ぎ目前後の音量差も
  // ほぼ0dBに収まった(freeway1: +3.13dB → -0.09dB)。長すぎると同じ音の重なりが増える。
  const INTERIOR_XFADE_S = 0.5;       // ループ継ぎ目のクロスフェード長
  // 低速/高速を乗り換える時間。この間は2つの音が重なって鳴る。
  const INTERIOR_SWITCH_S = 0.6;
  const interiorBuffers = new Map();  // url -> 加工済み AudioBuffer
  const interiorLoading = new Map();  // url -> Promise (二重ロード防止)
  let interiorVolume = 0.85;
  let interiorNode = null;            // 再生中の { src, gain, url }

  // 末尾 x サンプルを先頭へ重ねて、末尾→先頭が波形として連続するバッファを作る。
  // 出力末尾は src[outLen-1]、出力先頭は src[outLen] になるので元の並びが途切れない。
  function makeSeamlessLoop(buf) {
    const sr = buf.sampleRate;
    const x = Math.min(Math.round(INTERIOR_XFADE_S * sr), Math.floor(buf.length / 4));
    const outLen = buf.length - x;
    if (outLen <= 0) return buf;
    const out = ctx.createBuffer(buf.numberOfChannels, outLen, sr);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const src = buf.getChannelData(ch);
      const dst = out.getChannelData(ch);
      dst.set(src.subarray(0, outLen));
      for (let i = 0; i < x; i++) {
        const t = (i + 0.5) / x;
        dst[i] = src[i] * Math.sin(t * Math.PI / 2)
               + src[outLen + i] * Math.cos(t * Math.PI / 2);
      }
    }
    return out;
  }

  function loadInterior(url) {
    const done = interiorBuffers.get(url);
    if (done) return Promise.resolve(done);
    let p = interiorLoading.get(url);
    if (p) return p;
    p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} ${url}`);
        return r.arrayBuffer();
      })
      .then((ab) => ctx.decodeAudioData(ab))
      .then((buf) => {
        const looped = makeSeamlessLoop(buf);
        interiorBuffers.set(url, looped);
        interiorLoading.delete(url);
        return looped;
      })
      .catch((e) => { interiorLoading.delete(url); throw e; });
    interiorLoading.set(url, p);
    return p;
  }

  // 初回の切替で待たされないよう、あらかじめデコードしておく。
  function preloadInterior(urls) {
    unlock();
    if (!ctx) return;
    for (const url of urls) loadInterior(url).catch(() => {});
  }

  // 低速↔高速の乗り換えは「等パワークロスフェード」で重ねる。
  // 指数カーブ(0.0001↔音量)で交差させると、中間で両方が -33dB まで落ちて
  // 0.2秒ほど無音の穴があく。sin/cos なら二乗和が常に1で、road noise のような
  // 無相関の2音を重ねても音量が凹まない。
  const XFADE_POINTS = 64;
  function equalPowerCurve(peak, rising) {
    const curve = new Float32Array(XFADE_POINTS);
    for (let i = 0; i < XFADE_POINTS; i++) {
      const phase = (i / (XFADE_POINTS - 1)) * Math.PI / 2;
      curve[i] = peak * (rising ? Math.sin(phase) : Math.cos(phase));
    }
    return curve;
  }

  // 走行中のカーブ予約を安全に打ち切る(音量スライダー等が重なった時用)。
  function cancelGain(param, t) {
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t);
    else param.cancelScheduledValues(t);
  }

  function fadeOutInterior(sec, at) {
    const node = interiorNode;
    interiorNode = null;
    if (!node) return;
    const t = at ?? ctx.currentTime;
    const g = node.gain.gain;
    const from = g.value;
    cancelGain(g, t);
    g.setValueCurveAtTime(equalPowerCurve(from, false), t, sec);
    node.src.stop(t + sec + 0.02);
  }

  // 車内音を url のループへ切り替える。既に別の音が鳴っていればクロスフェードする。
  function playInterior(url) {
    unlock();
    if (!ctx) return;
    interiorWanted = url;
    if (interiorNode && interiorNode.url === url) return;
    loadInterior(url).then((buf) => {
      // 読み込み中に別の音へ切り替わった/停止した場合は捨てる。
      if (!ctx || interiorWanted !== url || (interiorNode && interiorNode.url === url)) return;
      // 新旧を同じ時刻から重ねる。片方だけ先に始まると合計音量が波打つ。
      // 時刻は少し先(0.03 秒後)にする。今の時刻ちょうどにすると、音の時計が進んだ瞬間にカーブが後ろへずれ、
      // カーブ終わりの音量固定と重なってエラーになり、次の乗り換えまで無音になっていた(利用者の指摘 2026-12-16)
      const t = ctx.currentTime + 0.03;
      try { fadeOutInterior(INTERIOR_SWITCH_S, t); } catch (e) { stopInteriorNow(); interiorWanted = url; }
      const gain = ctx.createGain();
      gain.gain.value = 0;             // カーブ開始前に鳴らさない
      try {
        gain.gain.setValueCurveAtTime(equalPowerCurve(interiorVolume, true), t, INTERIOR_SWITCH_S);
        // カーブ終了後の値を固定しておく(以降の音量変更の基準になる)。
        gain.gain.setValueAtTime(interiorVolume, t + INTERIOR_SWITCH_S + 0.01);
      } catch (e) { gain.gain.cancelScheduledValues(0); gain.gain.value = interiorVolume; }   // 予約できなくても鳴らす
      gain.connect(ctx.destination);   // 効果音のmasterとは独立(従来のAudio要素と同じ扱い)
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(gain);
      src.start();
      const node = { src, gain, url, steadyAt: t + INTERIOR_SWITCH_S + 0.2, ended: false };
      src.onended = () => { node.ended = true; };   // 止めていないのに終わったら、見張り(checkInterior)が鳴らし直す
      interiorNode = node;
    }).catch((e) => console.warn('interior sound failed:', e));
  }

  function stopInterior() {
    interiorWanted = null;
    if (ctx) { try { fadeOutInterior(0.12, ctx.currentTime + 0.03); } catch (e) { stopInteriorNow(); } }
  }

  // フェードを待たずに車内音を切る(silence() で suspend する時間軸は進まないため)。
  function stopInteriorNow() {
    interiorWanted = null;
    const node = interiorNode;
    interiorNode = null;
    if (!node) return;
    try { node.src.stop(); } catch (e) { /* 既に停止している */ }
    node.gain.disconnect();
  }

  // 車内音の見張り(毎フレーム): 鳴っているはずの車内音が、止まっていたり音量が 0 のまま残っていたりしたら直す
  // (走っていると数秒途切れて、また戻ることがあった。利用者の指示 2026-12-16)
  let interiorFixes = 0;
  let interiorWanted = null;   // 鳴らしたい車内音(playInterior で決め、stopInterior で消す)
  function checkInterior(t) {
    const node = interiorNode;
    if (!node) {   // 鳴らしたいのに何も鳴っていない(切り替えに失敗した)ときは鳴らし直す。読み込み中は待つ
      if (interiorWanted && !interiorLoading.has(interiorWanted)) { interiorFixes++; const u = interiorWanted; interiorWanted = null; playInterior(u); }
      return;
    }
    if (node.ended) { interiorNode = null; interiorFixes++; try { node.gain.disconnect(); } catch (e) { /* 外れている */ } playInterior(interiorWanted || node.url); return; }
    if (t > node.steadyAt && interiorVolume > 0.01 && node.gain.gain.value < interiorVolume * 0.5) {
      cancelGain(node.gain.gain, t); node.gain.gain.setValueAtTime(interiorVolume, t); node.steadyAt = t + 0.3; interiorFixes++;
    }
  }

  function setInteriorVolume(v) {
    interiorVolume = Math.max(0, Math.min(1, v));
    if (interiorNode) {
      // 乗り換えのカーブ中に呼ばれても例外にならないよう、先に予約を打ち切る。
      const t = ctx.currentTime;
      cancelGain(interiorNode.gain.gain, t);
      interiorNode.gain.gain.setTargetAtTime(interiorVolume, t, 0.05);
    }
  }

  function interiorPlaying() {
    return interiorNode ? interiorNode.url : '';
  }

  function toggle() {
    muted = !muted;
    if (ctx) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.03);
    return !muted;
  }

  // ゲーム効果音(エンジン・スクリーチ等)全体の音量 0..1。
  // ギアごとの重ね音だけの音量。0で消える。
  function setGearToneVolume(v) {
    gearToneVolume = Math.max(0, Math.min(1, v));
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v)) * 0.9;
    if (ctx && !muted) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.03);
  }

  // エンジン音・燃焼ノイズだけを消す。タイヤスクリーチ(ドリフト音)は
  // master 直結のまま残るので、車内音モード・無音モードでも鳴る。
  function setEngineMuted(v) {
    engineMuted = !!v;
  }

  // 重ね音の振幅変調を止め、素通し(1倍)へ戻す。アクセルを踏んだときに使う。
  function holdGearTone(t) {
    if (tonePulseOsc) {
      try { tonePulseOsc.stop(t); } catch { /* 既に停止済み */ }
      tonePulseOsc = null;
    }
    tonePulseGain.gain.cancelScheduledValues(t);
    tonePulseGain.gain.setTargetAtTime(0, t, 0.04);
    toneAmGain.gain.cancelScheduledValues(t);
    toneAmGain.gain.setTargetAtTime(1, t, 0.04);
  }

  // アクセルオフの余韻を鳴らし直す。脈の深さは土台と同じ量にしてあるので、
  // 音量は 0 と土台の2倍の間を行き来する = 完全に途切れる脈になる。
  // 立ち上がり → BOOST で持続 → FLOOR まで落として据え置き、の順。
  // 脈の位相を離した瞬間にそろえたいので、オシレータはその都度作り直す。
  function burbleGearTone(t) {
    const peak = t + GEAR_TONE_OFF_ATTACK;            // 脈が本来の大きさになる
    const fadeAt = peak + GEAR_TONE_OFF_HOLD;         // 落とし始め
    if (tonePulseOsc) {
      try { tonePulseOsc.stop(t); } catch { /* 既に停止済み */ }
    }
    tonePulseOsc = ctx.createOscillator();
    tonePulseOsc.type = 'sine';
    tonePulseOsc.frequency.value = GEAR_TONE_OFF_PULSE_RATE;
    tonePulseOsc.connect(tonePulseGain);
    tonePulseOsc.start(t);                            // 止めない(踏むまで鳴り続ける)
    for (const p of [toneAmGain.gain, tonePulseGain.gain]) {
      p.cancelScheduledValues(t);
      p.setValueAtTime(0, t);
      p.linearRampToValueAtTime(GEAR_TONE_OFF_BOOST, peak);
      p.setValueAtTime(GEAR_TONE_OFF_BOOST, fadeAt);
      p.linearRampToValueAtTime(GEAR_TONE_OFF_FLOOR, fadeAt + GEAR_TONE_OFF_FADE);
    }
  }

  // 鳴っている音を全て止め、次のユーザー操作(unlock)まで無音へ戻す。
  // ページ再読込で音が消えるのと同じ状態を、再読込せずに作る。
  // デモ画面が「ドラッグで鳴り始めたエンジン音」を消すために使う。
  function silence() {
    if (!ctx) return;
    stopInteriorNow();
    const t = ctx.currentTime;
    for (const v of rivalVoices) { v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(0, t); }
    for (const g of [engGain, engNoiseGain, screechGain, toneGain]) {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(0, t);
    }
    holdGearTone(t);
    rpmSmooth = 0;
    lastGear = -1;
    shiftAge = 1;
    lastRpm = acceleration = cruise = highLoad = 0;
    revN = 0;
    gearToneNow = null;
    gearToneThrottle = null;
    silenced = true;
    if (ctx.state === 'running') ctx.suspend();
  }

  /*
   * s: { gear, rpm (0..1 within the gear), throttle, slip (|lateral m/s|),
   *      drifting, brakeSkid, speed (|forward m/s|) }
   */
  function update(dt, s) {
    // ブラウザや機械の都合で止まった音は、次のキー操作を待たずに戻す(ゲームパッドのボタンでは戻せないため)。
    // silence() で止めた時は戻さない。止まった状態は 'suspended' のほか 'interrupted' のこともある
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed' && !silenced) {
      const now = performance.now();
      if (now - lastResumeTry > 500) { lastResumeTry = now; ctx.resume().catch(() => {}); audioRestarts++; }
    }
    if (!ctx || ctx.state !== 'running') { stallSince = 0; return; }
    const t = ctx.currentTime;
    // 'running' のままでも、音の時計が進まなくなる(音の出口が止まる)ことがある。1.5 秒止まっていたら一度止めて動かし直す
    {
      const now = performance.now();
      if (t !== lastCtxTime) { lastCtxTime = t; stallSince = 0; }
      else if (!stallSince) stallSince = now;
      else if (now - stallSince > 1500 && !silenced) { stallSince = 0; audioRestarts++; ctx.suspend().then(() => ctx.resume()).catch(() => {}); }
    }
    checkInterior(t);

    // 止まっていてアクセルも踏んでいないときは、何速に入っていてもエンジンは
    // アイドリングしているだけなので、ギア位置に関わらず N の音として鳴らす。
    const gear = (!s.throttle && s.speed < IDLE_SPEED) ? 1 : s.gear;
    const f = FREQS[gear] || FREQS[2];

    let rpm;
    if (gear === 1) {
      // neutral: nothing drives the wheels, so rev with the pedal
      revN += ((s.throttle ? 1 : 0) - revN) * Math.min(1, dt * (s.throttle ? 1.8 : 2.6));
      rpm = revN;
    } else {
      rpm = Math.min(1, s.rpm + (s.throttle ? 0.06 : 0));
    }
    rpmSmooth += (rpm - rpmSmooth) * Math.min(1, dt * 4);

    // 生の回転上昇率で判定。変速段差やペダル分の +0.06 は加速に含めない。
    const rising = s.throttle && gear >= 2 && gear === lastGear && dt > 0
      ? Math.max(0, Math.min(1, ((s.rpm - lastRpm) / dt - 0.003) / 0.032)) : 0;
    const shifted = gear !== lastGear;
    shiftAge = shifted && lastGear >= 2 && gear >= 2 && s.throttle
      ? 0 : Math.min(1, shiftAge + dt);
    lastGear = gear;
    lastRpm = s.rpm;
    acceleration += (rising - acceleration) * (1 - Math.exp(-dt / 0.18));
    const steady = gear === 6 && !shifted && s.throttle ? 1 - acceleration : 0;
    // 補正はアクセルON限定。OFFは従来の時定数で元の音に戻す。
    if (!s.throttle || gear !== 6) cruise = 0;
    else cruise += (steady - cruise) * (1 - Math.exp(-dt / (steady > cruise ? 0.72 : 0.12)));

    const freq = f[0] + (f[1] - f[0]) * rpmSmooth;

    // 燃焼のムラ(ドコドコ感)は全ギア共通。アイドル(低回転)ほど脈動が強く、
    // 高回転ほど滑らかな唸りになる。エンジンらしさの肝。
    const rough = 0.3 + 0.55 * (1 - rpmSmooth);
    roughPhase += dt * (16 + rpmSmooth * 42);   // 約2.5Hz(アイドル)〜9Hz(高回転)
    const wobble = rough * (
      Math.sin(roughPhase) * 0.012 +
      Math.sin(roughPhase * 0.37 + 0.9) * 0.006
    );
    const roughFreq = freq * (1 + wobble);
    osc1.frequency.setTargetAtTime(roughFreq, t, 0.02);
    osc2.frequency.setTargetAtTime(roughFreq * (1 - wobble * 0.4), t, 0.02);
    oscSub.frequency.setTargetAtTime(roughFreq / 2, t, 0.02);

    // 巡航中の規則的なうなりと高域の共鳴だけを引く。基本音の音程は維持。
    const blendTime = s.throttle ? 0.055 : 0.006;
    const driving = s.throttle && gear >= 2;
    const bass = driving ? (GEAR_BODY[gear] ?? 1) : 1;
    // シフト直後の負荷抜け。ペダルを戻したときは従来の減速音だけにする。
    const clutch = driving ? Math.min(1, Math.max(0, (shiftAge - 0.055) / 0.15)) : 1;
    // 加速音を全段で抑え、5速は副音のうなりを主音に置き換える。
    // 巡航に移っても低音を増やさず、中域の厚さを保つ。
    const level = driving ? (0.81 + 0.105 * cruise) * (0.8 + 0.2 * clutch) : 1;
    // 5速の回転上昇に合わせて合成音から排気主体へ連続的に移行。
    // 高速域ではデチューンのうなり・固定周期の変調を残さない。
    const ramp = Math.max(0, Math.min(1, (s.rpm - 0.54) / 0.28));
    const target = gear === 6 && driving ? ramp * ramp * (3 - 2 * ramp) : 0;
    highLoad += (target - highLoad) * (1 - Math.exp(-dt / (target > highLoad ? 0.18 : 0.05)));
    const mix = driving && gear === 6 ? highLoad : 0;
    const original = Math.cos(mix * Math.PI / 2);
    const pipes = Math.sin(mix * Math.PI / 2);
    header.playbackRate.setTargetAtTime(freq * 0.5 / exhaustRate, t, 0.02);
    headerGain.gain.setTargetAtTime(9.5 * pipes * clutch, t, blendTime);
    mainVoice.gain.setTargetAtTime(level * (1 + 0.64 * cruise) * original, t, blendTime);
    subGain.gain.setTargetAtTime(driving ? 0.44 * bass * original : 0.4, t, blendTime);
    secondVoice.gain.setTargetAtTime(level * (1 - 0.72 * cruise) * original, t, blendTime);
    formant1.gain.setTargetAtTime(6 - 1.8 * cruise, t, blendTime);
    formant2.gain.setTargetAtTime(4.5 - 5.5 * cruise, t, blendTime);
    const breath = Math.sin(t * 1.83) * 0.045 + Math.sin(t * 3.17) * 0.028;
    exhaust.playbackRate.setTargetAtTime(roughFreq * 0.5 * (1 + breath * 0.03) / exhaustRate, t, 0.02);
    const body = driving ? bass * (0.93 + 0.39 * acceleration) * clutch : 0;
    const intakeLoad = driving && rising > 0 && !s.autoDrive
      ? clutch * acceleration * Math.sin(Math.PI * Math.min(1, s.rpm)) : 0;
    intakeGain.gain.setTargetAtTime(1.35 * intakeLoad * original, t, intakeLoad > 0 ? 0.045 : 0.012);
    exhaustGain.gain.setTargetAtTime(body * (1 + breath) * original, t, blendTime);

    // 明るさ(倍音)はスロットルと回転で開く: 踏むと硬く鋭く、離すと丸く。
    const bright = 320 + roughFreq * 4 + rpmSmooth * 900 + (s.throttle ? 1500 : 0);
    filt.frequency.setTargetAtTime(bright + (Math.min(bright, 560 + roughFreq * 1.4) - bright) * cruise, t, 0.04);

    // 音量に脈動(ドコドコ)を乗せる。全体を0.8倍(既定がうるさいため20%減)。
    const vol = (0.05 + 0.10 * rpmSmooth + (s.throttle ? 0.05 : 0)) * 0.8;
    const pulse = 1 + rough * (Math.sin(roughPhase) * 0.13 + Math.sin(roughPhase * 0.5) * 0.06);
    engGain.gain.setTargetAtTime(engineMuted ? 0 : Math.max(0, vol * (1 + (pulse - 1) * original)), t, 0.03);

    // 燃焼ノイズ(全ギア。踏むと増え、回転で明るくなる)。エンジン音と同じく20%減。
    // 自動運転中は鳴らさない。エンジン音は上のオシレータ(最初の層)だけにする。
    const engineNoise = (0.006 + rpmSmooth * 0.02 + (s.throttle ? 0.018 : 0.004)) * 0.8;
    engNoiseGain.gain.setTargetAtTime(
      engineMuted || s.autoDrive ? 0 : engineNoise * level * (1 - 0.85 * cruise), t, 0.035
    );
    engNoiseFilter.frequency.setTargetAtTime(200 + roughFreq * 2, t, 0.05);

    // ギアごとの重ね音。設定のあるギアでだけ鳴らし、音量は別建てで持つ。
    // 波形とローパスはアクセルの踏み具合で切り替える。
    // 踏んでいる間は鳴らしっぱなし、離した瞬間に脈打つ余韻へ切り替える。
    // 余韻を叩き直すのはアクセルを離した瞬間だけ。止まって N の音に変わる
    // ときにも音程は切り替わるが、そこで余韻を鳴らし直すと不自然になる。
    // 自動運転中は重ね音を鳴らさない。自分で操作していないのに音だけ賑やかに
    // なってうるさいため。エンジン音そのものは従来どおり鳴らす。
    const wasThrottle = gearToneThrottle;
    gearToneThrottle = !!s.throttle;
    const tone = s.autoDrive ? undefined : GEAR_TONES[gear];
    const toneKey = tone ? `${gear}/${s.throttle ? 'on' : 'off'}` : null;
    if (tone && gearToneNow !== toneKey) {
      gearToneNow = toneKey;
      toneOsc.type = s.throttle ? GEAR_TONE_ON_WAVE : GEAR_TONE_OFF_WAVE;
      toneOsc.frequency.setTargetAtTime(tone.freq, t, 0.05);
      toneModOsc.frequency.setTargetAtTime(GEAR_TONE_MOD_RATE, t, 0.05);
      toneModGain.gain.setTargetAtTime(tone.depth, t, 0.05);
      if (s.throttle) {
        toneFilt.frequency.setTargetAtTime(GEAR_TONE_ON_LPF, t, 0.06);
        holdGearTone(t);
      } else {
        // 離すときは即座に閉じる。なめらかに落とすと、閉じきる前の開いた
        // フィルタを鋸波が通り抜けて、頭の一発だけ明るく大きくなる。
        toneFilt.frequency.cancelScheduledValues(t);
        toneFilt.frequency.setValueAtTime(GEAR_TONE_OFF_LPF, t);
        if (wasThrottle) burbleGearTone(t);
      }
    }
    if (!tone) {
      if (gearToneNow !== null) holdGearTone(t);
      gearToneNow = null;
    }
    if (gear === 6 && tone && s.throttle) {
      toneFilt.frequency.setTargetAtTime(GEAR_TONE_ON_LPF * (1 - 0.94 * cruise), t, 0.06);
    }
    toneGain.gain.setTargetAtTime(tone && !engineMuted ? gearToneVolume * bass * original : 0, t, 0.08);

    // screech: whichever is stronger — drifting or locked-up braking
    const drift = s.drifting ? Math.min(1, Math.max(0, s.slip - 1.5) / 5) : 0;
    const brake = s.brakeSkid ? Math.min(1, s.speed / 22) : 0;
    screechGain.gain.setTargetAtTime(Math.max(drift, brake) * 0.6, t, 0.06);   // 従来の1.5倍
    bp1.frequency.setTargetAtTime(700 + s.slip * 25 + (brake > drift ? 150 : 0), t, 0.1);
  }

  // ---- ライバル車のエンジン音(近い 3 台まで)。速さから簡単なギアと回転を作り、距離で小さく、左右に振る ----
  const rivalVoices = [];
  let rivalWave = null;
  function rivalVoice(k) {
    if (rivalVoices[k]) return rivalVoices[k];
    if (!rivalWave) {
      const N = 24, wr = new Float32Array(N), wi = new Float32Array(N);
      for (let n = 1; n < N; n++) { let a = 1 / n; if (n > 5) a *= Math.pow(0.8, n - 5); if (n % 2) a *= 1.15; wi[n] = a; }
      rivalWave = ctx.createPeriodicWave(wr, wi);
    }
    const osc = ctx.createOscillator(); osc.setPeriodicWave(rivalWave); osc.frequency.value = 60;
    const sub = ctx.createOscillator(); sub.type = 'triangle'; sub.frequency.value = 30;
    const subG = ctx.createGain(); subG.gain.value = 0.5;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.value = 0;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    osc.connect(lp); sub.connect(subG); subG.connect(lp); lp.connect(g);
    if (pan) { g.connect(pan); pan.connect(master); } else g.connect(master);
    osc.start(); sub.start();
    return (rivalVoices[k] = { osc, sub, lp, g, pan, rpm: 0 });
  }
  // list: [{ dist (m), pan (-1..1), speed (m/s), accel (true/false) }]
  function setRivals(list) {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime, n = Math.max(list.length, rivalVoices.length);
    for (let k = 0; k < n; k++) {
      const r = list[k], v = rivalVoice(k);
      if (!r || muted || engineMuted) { v.g.gain.setTargetAtTime(0, t, 0.15); continue; }
      // 速さから、ギア(約 16 m/s ごと)とギアの中の回転
      const g = Math.min(4, Math.floor(r.speed / 16)), frac = Math.min(1, (r.speed - g * 16) / 16);
      const band = FREQS[Math.min(6, g + 2)], f = band[0] + (band[1] - band[0]) * (0.25 + 0.75 * frac);
      v.osc.frequency.setTargetAtTime(f, t, 0.08); v.sub.frequency.setTargetAtTime(f / 2, t, 0.08);
      v.lp.frequency.setTargetAtTime(r.accel ? 1400 : 650, t, 0.1);
      const vol = 0.22 / (1 + (r.dist / 14) ** 2) * (r.accel ? 1 : 0.7);
      v.g.gain.setTargetAtTime(vol * volume, t, 0.12);
      if (v.pan) v.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, r.pan)), t, 0.1);
    }
  }

  return {
    setRivals,
    unlock, toggle, setEngineMuted, setVolume, update, silence, playGearShift,
    setGearToneVolume,
    playInterior, stopInterior, preloadInterior, setInteriorVolume, interiorPlaying,
    bands: FREQS,
    _debug() {
      return ctx ? {
        state: ctx.state,
        freq: osc1.frequency.value,
        engVol: engGain.gain.value,
        engNoiseVol: engNoiseGain.gain.value,
        screech: screechGain.gain.value,
        interior: interiorPlaying(),
        interiorFixes,
        audioRestarts,
        gearTone: toneGain ? +toneGain.gain.value.toFixed(4) : null,
        gearToneVolume,
        gearToneWave: toneOsc ? toneOsc.type : null,
        gearToneFreq: toneOsc ? +toneOsc.frequency.value.toFixed(1) : null,
        gearToneLpf: toneFilt ? +toneFilt.frequency.value.toFixed(0) : null,
        gearToneModRate: toneModOsc ? +toneModOsc.frequency.value.toFixed(1) : null,
        gearToneModDepth: toneModGain ? +toneModGain.gain.value.toFixed(0) : null,
        gearToneAm: toneAmGain ? +toneAmGain.gain.value.toFixed(4) : null,
        gearTonePulse: tonePulseGain ? +tonePulseGain.gain.value.toFixed(4) : null,
        gearToneOffPulseRate: GEAR_TONE_OFF_PULSE_RATE,
        gearToneOffAttack: GEAR_TONE_OFF_ATTACK,
        gearToneGear: gearToneNow,   // 実際に鳴らしているギア/アクセル状態
        gearToneOffHold: GEAR_TONE_OFF_HOLD,
        gearToneOffFade: GEAR_TONE_OFF_FADE,
        gearToneOffFloor: GEAR_TONE_OFF_FLOOR,
        gearShiftSounds,
        gearSoundReady: !!gearBuffer,
      } : null;
    },
  };
}

export const AUDIO = audioModule();
