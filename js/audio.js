/*
 * Procedural car audio built on the Web Audio API — no sound files.
 *
 * Player: a four-stroke inline four, with a separate crank order, a
 * cylinder-dependent exhaust pulse train and filtered intake resonance.
 * Rivals keep their original pitch bands.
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
  let master, engGain, filt, osc1, exhaust, exhaustRate, intake, intakeGain;
  let lastGear = null, lastThrottle = false, shiftAge = 1, liftAge = 10;
  let rushGain, rushBand;
  // 各段の回転域に対する吸気音量。最高速が回転上限より低い場合は
  // 下の回転上昇判定でも閉じる。
  const rushCurve = [[0.2,0], [0.4,0.35], [0.6,0.8], [0.75,1], [0.9,0.4], [1,0]];
  function rushLevel(rpm) {
    if (rpm <= 0.2 || rpm >= 1) return 0;
    for (let i = 1; i < rushCurve.length; i++) {
      const [x1,y1] = rushCurve[i];
      if (rpm > x1) continue;
      const [x0,y0] = rushCurve[i-1];
      return y0 + (y1-y0)*(rpm-x0)/(x1-x0);
    }
    return 0;
  }
  let drive = 0, firing = 29, previousRpm = 0, acceleration = 0;
  let screechGain, bp1, bp2;
  let muted = false;
  let volume = 0.9;          // マスター音量(音楽モードのスライダーから調節)
  let engineMuted = false;   // エンジン系のみ消す(ドリフト音は残す)
  let rpmSmooth = 0;
  let roughPhase = 0;
  let revN = 0;              // free-rev state for neutral
  // 排気に重ねるクランク回転音。歯車ごとに音程を固定しない。
  const GEAR_TONE_OFF_PULSE_RATE = 14;
  // これより遅ければ「止まっている」とみなす(m/s)。約1.8km/h。
  // 完全な 0 だけを見ると、わずかな転がりで音が行き来してしまう。
  const IDLE_SPEED = 0.5;
  let toneOsc, toneFilt, toneGain, toneAmGain, tonePulseGain, tonePulseOsc;
  let gearToneVolume = 0.125;  // 重ね音の音量(アクセルON/OFF共通)
  let gearToneNow = null;      // 今あてているギア(切り替え時だけ設定し直す)

  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);

    // ----- engine -----
    engGain = ctx.createGain();
    engGain.gain.value = 0;

    // 2回転で4回着火。気筒ごとの圧力差と燃焼ごとのばらつきを分ける。
    // ループ末尾の減衰分は先頭に加算し、継ぎ目のクリックを防ぐ。
    const step = Math.round(ctx.sampleRate / 150);
    const bufPulse = ctx.createBuffer(1, 512 * step, ctx.sampleRate);
    exhaustRate = ctx.sampleRate / step;
    const wave = bufPulse.getChannelData(0);
    const strength = [1, 0.72, 0.92, 0.8], delay = [0, 0.025, -0.009, 0.014];
    for (let n = 0; n < 512; n++) {
      const amp = strength[n % 4] * (0.74 + Math.random() * 0.52);
      const pos = Math.round(step * (n + delay[n % 4] + (Math.random()-0.5)*0.038));
      const decay = 4.3 + Math.random()*1.3;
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
    exhaust.playbackRate.value = 29/exhaustRate;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 36; hp.Q.value = -3;
    filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 400; filt.Q.value = -3;
    const body = ctx.createBiquadFilter();
    body.type = 'peaking'; body.frequency.value = 108; body.Q.value = 0.9; body.gain.value = 3;
    exhaust.connect(hp).connect(filt).connect(body).connect(engGain);
    // 車体に伝わる回転音。燃焼の周波数の半分で回す。
    osc1 = ctx.createOscillator();
    osc1.frequency.value = 14.5;
    const crank = ctx.createGain();
    crank.gain.value = 0.16;
    osc1.connect(crank).connect(engGain);
    // 固定した吸気共鳴を通過する倍音だけを負荷に応じて足す。
    intake = ctx.createBiquadFilter();
    intake.type = 'bandpass'; intake.frequency.value = 510; intake.Q.value = 1.35;
    intakeGain = ctx.createGain(); intakeGain.gain.value = 0;
    exhaust.connect(intake).connect(intakeGain).connect(engGain);
    engGain.connect(master);
    exhaust.start(); osc1.start();

    // ----- tyre screech -----
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    // 別の再生ノードで低い吸気音を作る。タイヤ音の音量・音程は変えない。
    const rush = ctx.createBufferSource();
    rush.buffer = buf;
    rush.loop = true;
    rush.playbackRate.value = 0.48;
    rushBand = ctx.createBiquadFilter();
    rushBand.type = 'bandpass';
    rushBand.Q.value = 1.05;
    const rolloff = ctx.createBiquadFilter();
    rolloff.type = 'lowpass';
    rolloff.frequency.value = 660;
    rolloff.Q.value = -3;
    rushGain = ctx.createGain();
    rushGain.gain.value = 0;
    rush.connect(rushBand).connect(rolloff).connect(rushGain).connect(master);
    rush.start();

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
    toneOsc.type = 'triangle';
    toneOsc.frequency.value = 14.5;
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
    toneOsc.start();
    tonePulseOsc = ctx.createOscillator();
    tonePulseOsc.frequency.value = GEAR_TONE_OFF_PULSE_RATE;
    tonePulseOsc.connect(tonePulseGain);
    tonePulseOsc.start();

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

  // エンジン音だけを消す。タイヤスクリーチ(ドリフト音)は
  // master 直結のまま残るので、車内音モード・無音モードでも鳴る。
  function setEngineMuted(v) {
    engineMuted = !!v;
    if (engineMuted && ctx) {
      stopBark(ctx.currentTime);
      rushGain.gain.setTargetAtTime(0,ctx.currentTime,0.009);
    }
  }

  // アクセルオフの排気音。短い二連音のあとに間を置いて一発。
  // 空気音とは別に、急減衰する排気管の共鳴と反射だけで作る。
  let barkBuffer, barkVoice;
  function exhaustBark(t, rpm, downshift) {
    if (!barkBuffer) {
      const rate = ctx.sampleRate;
      barkBuffer = ctx.createBuffer(1, Math.ceil(0.17*rate), rate);
      const samples = barkBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) {
        const u = i/rate;
        const phase = 2*Math.PI*(94*u + 1.28*(1-Math.exp(-88*u)));
        const body = Math.sin(phase) + 0.50*Math.sin(2*phase) + 0.27*Math.sin(3*phase);
        const crack = Math.sin(2*Math.PI*528*u) + 0.52*Math.sin(2*Math.PI*835*u);
        const v = body*Math.exp(-28*u) + 0.76*crack*Math.exp(-86*u);
        samples[i] = Math.tanh(1.65*v)*Math.min(1,u/0.0012,(0.17-u)/0.025);
      }
    }
    stopBark(t);
    const bus = ctx.createGain();
    bus.gain.value = (0.15 + 0.21*rpm)*(downshift ? 0.78 : 1);
    bus.connect(master);
    const hits = downshift ? [[0.045,1],[0.14,0.64]] :
      [[0.055,1],[0.142,0.81],[0.40+Math.random()*0.08,0.93]];
    const sources = [];
    for (const [offset, level] of hits) {
      const src = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer = barkBuffer;
      src.playbackRate.value = 0.75+0.3*rpm+0.095*(Math.random()-0.5);
      gain.gain.value = level;
      src.connect(gain).connect(bus);
      src.start(t + offset);
      sources.push(src);
    }
    const voice = {bus,sources};
    barkVoice = voice;
    sources.at(-1).onended = () => {
      bus.disconnect();
      if (barkVoice === voice) barkVoice = null;
    };
  }

  function stopBark(t) {
    if (!barkVoice) return;
    barkVoice.bus.gain.setTargetAtTime(0,t,0.004);
    for (const src of barkVoice.sources) src.stop(t+0.024);
    barkVoice = null;
  }

  function holdGearTone(t) {
    tonePulseGain.gain.setTargetAtTime(0, t, 0.04);
    toneAmGain.gain.setTargetAtTime(1, t, 0.04);
  }

  // 鳴っている音を全て止め、次のユーザー操作(unlock)まで無音へ戻す。
  // ページ再読込で音が消えるのと同じ状態を、再読込せずに作る。
  // デモ画面が「ドラッグで鳴り始めたエンジン音」を消すために使う。
  function silence() {
    if (!ctx) return;
    stopInteriorNow();
    const t = ctx.currentTime;
    for (const v of rivalVoices) { v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(0, t); }
    for (const g of [engGain, rushGain, screechGain, toneGain]) {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(0, t);
    }
    stopBark(t);
    holdGearTone(t);
    rpmSmooth = previousRpm = acceleration = drive = 0;
    lastGear = null; lastThrottle = false; shiftAge = 1; liftAge = 10; firing = 29;
    revN = 0;
    gearToneNow = null;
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
    const pedal = !!s.throttle;
    const ease = seconds => 1 - Math.exp(-dt / seconds);
    const shift = lastGear >= 2 && gear >= 2 && gear !== lastGear;
    if (shift) shiftAge = 0;
    if (!pedal && lastThrottle && gear >= 2) liftAge = 0;
    if (pedal || gear < 2) liftAge = 10;
    if (gear === 1) revN += ((pedal ? 1 : 0)-revN)*ease(pedal ? 0.42 : 0.29);
    else revN = 0;
    const rpm = gear === 1 ? revN : Math.max(0, Math.min(1, s.rpm));
    const downshift = shift && gear < lastGear;
    if (pedal || gear < 2 || s.autoDrive || engineMuted || s.speed < 5) {
      stopBark(t);
    } else if (rpm > 0.38 && (lastThrottle || downshift)) {
      exhaustBark(t, rpm, downshift && !lastThrottle);
    }
    const slope = shift || lastGear !== gear ? 0 : (rpm-previousRpm)/Math.max(0.001,dt);
    acceleration += (Math.max(0,Math.min(1,slope*6))-acceleration)*ease(0.23);
    previousRpm = rpm;
    rpmSmooth += (rpm-rpmSmooth)*ease(0.09);
    // 変速中は一旦負荷を抜く。回転の追従と負荷の戻りは別々に扱う。
    const clutch = Math.min(1, Math.max(0,(shiftAge-0.065)/0.14));
    // 加速のごく小さい揺れを除外。変速直後はクラッチがつながるまで待つ。
    const rising = pedal && gear >= 2 && !engineMuted && !s.autoDrive && slope > 0.003;
    const rush = rising ? rushLevel(rpm)*clutch*Math.min(1,(slope-0.003)/0.027) : 0;
    rushBand.frequency.setTargetAtTime(175+235*rpm,t,0.04);
    rushGain.gain.setTargetAtTime(0.31*rush,t,rush > 0 ? 0.038 : 0.012);
    const top = gear === 6;
    const load = pedal ? (0.46 + 0.54*acceleration)*clutch : 0;
    drive += (load-drive)*ease(load > drive ? 0.085 : 0.03);
    const overrun = !pedal && gear >= 2 ? rpmSmooth : 0;
    const tail = overrun*Math.exp(-liftAge/0.85);
    // 4気筒4ストロークの着火周波数 = 回転数 / 30。
    const ceiling = [139,186,192,203,208,198,180][gear] ?? 180;
    const target = Math.max(29, gear === 1 ? 29+rpm*(ceiling-29) :
      ceiling*rpm + (pedal ? 22*Math.max(0,1-3*rpm) : 0));
    firing += (target-firing)*ease(shiftAge < 0.21 ? 0.07 : 0.105);
    roughPhase += dt*(9+rpmSmooth*13);
    const flutter = (0.003+0.014*(1-rpmSmooth))*
      (Math.sin(roughPhase)+0.48*Math.sin(roughPhase*0.39));
    const breath = Math.sin(t*1.83)*0.045+Math.sin(t*3.17)*0.028;
    const hz = firing*(1+flutter+breath*0.029);
    osc1.frequency.setTargetAtTime(hz/2,t,0.014);
    exhaust.playbackRate.setTargetAtTime(hz/exhaustRate,t,0.014);
    const cruise = top ? 1-acceleration : 0;
    filt.frequency.setTargetAtTime(260+hz*1.35+drive*(970-550*cruise)+tail*155,t,0.04);
    intakeGain.gain.setTargetAtTime(0.08+drive*(1.08-0.67*cruise)+0.16*tail,t,0.05);
    const vol = (0.112+0.079*rpmSmooth+0.15*drive+0.036*overrun+0.036*tail)
      *(1+breath)*(1-0.13*cruise)*(0.74+0.26*clutch);
    engGain.gain.setTargetAtTime(engineMuted ? 0 : vol,t,0.022);
    // アクセルオフ時の脈は回転と一緒に遅くなり、自然に減衰する。
    toneOsc.frequency.setTargetAtTime(hz*0.5,t,0.014);
    toneFilt.frequency.setTargetAtTime(145+drive*280,t,0.038);
    tonePulseOsc.frequency.setTargetAtTime(5+hz*0.052,t,0.055);
    tonePulseGain.gain.setTargetAtTime(0.09*overrun+0.54*tail,t,0.03);
    toneAmGain.gain.setTargetAtTime(0.18+0.29*drive+0.33*overrun+0.31*tail,t,0.035);
    toneGain.gain.setTargetAtTime(s.autoDrive || engineMuted ? 0 : gearToneVolume,t,0.045);
    gearToneNow = s.autoDrive ? null : gear+'/'+(pedal ? 'on' : 'off');
    lastThrottle = pedal; lastGear = gear;
    shiftAge += dt; liftAge += dt;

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
        freq: osc1.frequency.value * 2,
        engVol: engGain.gain.value,
        engNoiseVol: rushGain.gain.value,
        screech: screechGain.gain.value,
        interior: interiorPlaying(),
        interiorFixes,
        audioRestarts,
        gearTone: toneGain ? +toneGain.gain.value.toFixed(4) : null,
        gearToneVolume,
        gearToneWave: toneOsc ? toneOsc.type : null,
        gearToneFreq: toneOsc ? +toneOsc.frequency.value.toFixed(1) : null,
        gearToneLpf: toneFilt ? +toneFilt.frequency.value.toFixed(0) : null,
        gearToneModRate: 0, gearToneModDepth: 0,
        gearToneAm: toneAmGain ? +toneAmGain.gain.value.toFixed(4) : null,
        gearTonePulse: tonePulseGain ? +tonePulseGain.gain.value.toFixed(4) : null,
        gearToneOffPulseRate: tonePulseOsc.frequency.value,
        gearToneGear: gearToneNow,
        gearShiftSounds,
        gearSoundReady: !!gearBuffer,
      } : null;
    },
  };
}

export const AUDIO = audioModule();
