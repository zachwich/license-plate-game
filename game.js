(function () {
  const screens = {
    start: document.getElementById("screen-start"),
    game: document.getElementById("screen-game"),
    results: document.getElementById("screen-results"),
  };

  const startBtn = document.getElementById("start-btn");
  const startStatus = document.getElementById("start-status");
  const qLabel = document.getElementById("q-label");
  const scoreValue = document.getElementById("score-value");
  const timerReadout = document.getElementById("timer-readout");
  const timer = document.getElementById("timer");
  const timerFill = document.getElementById("timer-fill");
  const plateImg = document.getElementById("plate-img");
  const plateWindow = document.getElementById("plate-window");
  const statusEl = document.getElementById("status");
  const choicesEl = document.getElementById("choices");
  const scoreBig = document.getElementById("score-big");
  const resultVehicle = document.getElementById("result-vehicle");
  const resultTitle = document.getElementById("result-title");
  const resultSub = document.getElementById("result-sub");
  const namedLine = document.getElementById("named-line");
  const missedWrap = document.getElementById("missed-wrap");
  const againBtn = document.getElementById("again-btn");
  const nextBtn = document.getElementById("next-btn");
  const menuBtn = document.getElementById("menu-btn");
  const live = document.getElementById("live");
  const creditsDialog = document.getElementById("credits-dialog");
  const creditsList = document.getElementById("credits-list");

  let states = [];
  let questionsPerGame = 10;
  let secondsPerQuestion = 12;
  let choiceCount = 4;

  let round = [];
  let qIndex = 0;
  let score = 0;
  let locked = false;
  let activeToken = 0;
  let lastShownSecond = null;
  let expireTimer = 0;
  let feedbackTimer = 0;
  let raf = 0;

  const muteBtn = document.getElementById("mute-btn");
  const SOUND_KEY = "lpg-muted";
  let muted = false;
  let gestureUsed = false;
  let audioCtx = null;
  let master = null;
  let noiseBuf = null;
  let bed = null;
  let bedTimer = 0;
  let bedNext = 0;
  let bedStep = 0;
  let questionRush = false;
  const bedVoices = [];
  const stingVoices = [];
  const MENU_MELODY = [76, 0, 79, 81, 79, 0, 84, 81, 79, 76, 74, 0, 76, 79, 76, 0, 72, 0, 76, 79, 76, 0, 81, 79, 77, 74, 72, 0, 74, 76, 74, 0];
  const MENU_BASS = [48, 0, 0, 48, 0, 0, 48, 55, 45, 0, 0, 45, 0, 0, 45, 52, 41, 0, 0, 41, 0, 0, 41, 48, 43, 0, 0, 43, 0, 0, 43, 50];

  try {
    muted = localStorage.getItem(SOUND_KEY) === "1";
  } catch (err) {
    muted = false;
  }

  function rememberMute() {
    try {
      localStorage.setItem(SOUND_KEY, muted ? "1" : "0");
    } catch (err) {
      /* private mode can refuse storage; the in-memory choice still applies */
    }
  }

  function paintMute() {
    muteBtn.classList.toggle("is-muted", muted);
    muteBtn.setAttribute("aria-pressed", muted ? "true" : "false");
    muteBtn.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound");
  }

  function midi(note) {
    return 440 * Math.pow(2, (note - 69) / 12);
  }

  function ensureAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) {
      audioCtx = new AC();
      master = audioCtx.createGain();
      master.gain.value = 1;
      master.connect(audioCtx.destination);
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    const poke = audioCtx.createBufferSource();
    poke.buffer = audioCtx.createBuffer(1, 1, audioCtx.sampleRate);
    poke.connect(master);
    poke.start(0);
    return audioCtx;
  }

  function holdVoice(list, node) {
    list.push(node);
    node.onended = function () {
      const at = list.indexOf(node);
      if (at >= 0) list.splice(at, 1);
    };
  }

  function stopNodes(list) {
    list.splice(0).forEach(function (node) {
      try { node.stop(); } catch (err) { /* already ended */ }
    });
  }

  function tone(list, freq, time, dur, type, peak, freqTo) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, freq), time);
    if (freqTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), time + dur);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peak, time + Math.min(0.02, dur * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(time);
    osc.stop(time + dur + 0.05);
    holdVoice(list, osc);
  }

  function noiseHit(list, time, dur, peak, freq, q) {
    if (!noiseBuf) {
      const len = audioCtx.sampleRate;
      noiseBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    }
    const src = audioCtx.createBufferSource();
    const filter = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();
    src.buffer = noiseBuf;
    src.loop = true;
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq, time);
    filter.Q.value = q;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peak, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(time);
    src.stop(time + dur + 0.03);
    holdVoice(list, src);
  }

  function playMenuStep(index, time) {
    const i = index % MENU_MELODY.length;
    if (i % 4 === 0) noiseHit(bedVoices, time, 0.09, 0.28, 90, 0.7);
    if (i % 8 === 4) noiseHit(bedVoices, time, 0.07, 0.16, 1800, 0.8);
    noiseHit(bedVoices, time, 0.03, i % 2 ? 0.035 : 0.06, 7000, 0.6);
    if (MENU_BASS[i]) tone(bedVoices, midi(MENU_BASS[i]), time, 0.18, "triangle", 0.22);
    if (MENU_MELODY[i]) tone(bedVoices, midi(MENU_MELODY[i]), time, 0.16, "square", 0.14);
  }

  const QUESTION_STEP = 0.46;
  const QUESTION_MELODY = [62, 65, 69, 65, 64, 60, 62, 0];

  function playQuestionStep(index, time, rush) {
    const i = index % QUESTION_MELODY.length;
    tone(bedVoices, rush ? 830 : 740, time, rush ? 0.03 : 0.045, "sine", rush ? 0.12 : 0.06);
    if (i % 4 === 0) tone(bedVoices, rush ? 196 : 147, time, rush ? 0.1 : 0.2, "triangle", rush ? 0.1 : 0.055);
    if (QUESTION_MELODY[i]) {
      tone(bedVoices, midi(QUESTION_MELODY[i] + (rush ? 12 : 0)), time, rush ? 0.08 : 0.18, "triangle", rush ? 0.09 : 0.05);
    }
  }

  function pumpBed() {
    if (!bed || !audioCtx || muted) return;
    const step = bed === "question" ? (questionRush ? QUESTION_STEP * 0.44 : QUESTION_STEP) : 0.23;
    const horizon = audioCtx.currentTime + 0.28;
    while (bedNext < horizon) {
      if (bed === "menu") playMenuStep(bedStep, bedNext);
      else playQuestionStep(bedStep, bedNext, questionRush);
      bedNext += step;
      bedStep += 1;
    }
    bedTimer = setTimeout(pumpBed, 50);
  }

  function stopBed() {
    bed = null;
    clearTimeout(bedTimer);
    stopNodes(bedVoices);
  }

  function startBed(kind) {
    stopBed();
    stopNodes(stingVoices);
    bed = kind;
    if (muted) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    bedNext = ctx.currentTime + 0.04;
    bedStep = 0;
    pumpBed();
  }

  function playHorn() {
    if (muted || !ensureAudio()) return;
    const t = audioCtx.currentTime + 0.01;
    tone(stingVoices, 466, t, 0.12, "square", 0.26);
    tone(stingVoices, 587, t, 0.12, "square", 0.16);
    tone(stingVoices, 466, t + 0.18, 0.16, "square", 0.28);
    tone(stingVoices, 587, t + 0.18, 0.16, "square", 0.18);
    tone(stingVoices, 1047, t + 0.36, 0.16, "triangle", 0.2);
  }

  function playSiren() {
    if (muted || !ensureAudio()) return;
    const t = audioCtx.currentTime + 0.01;
    tone(stingVoices, 520, t, 0.28, "sawtooth", 0.22, 1380);
    tone(stingVoices, 1380, t + 0.28, 0.26, "sawtooth", 0.18, 640);
    tone(stingVoices, 560, t + 0.54, 0.26, "sawtooth", 0.2, 1460);
    noiseHit(stingVoices, t, 0.12, 0.14, 180, 0.6);
  }

  function playFanfare(correctCount, total) {
    if (muted || !ensureAudio()) return;
    const n = scoreOnTenScale(correctCount, total);
    const t = audioCtx.currentTime + 0.02;
    let notes;
    if (n <= 3) notes = [55, 51, 48];
    else if (n <= 6) notes = [60, 64, 67, 72];
    else if (n <= 8) notes = [60, 64, 67, 72, 76];
    else notes = [60, 64, 67, 72, 76, 79, 84];
    notes.forEach(function (note, i) {
      const dur = i === notes.length - 1 ? 0.42 : 0.2;
      tone(stingVoices, midi(note), t + i * 0.11, dur, n <= 3 ? "square" : "triangle", n >= 9 ? 0.3 : 0.24);
      if (n >= 7) tone(stingVoices, midi(note - 12), t + i * 0.11, dur, "triangle", 0.1);
    });
  }

  function soundForScreen() {
    if (muted) return;
    if (screens.game.classList.contains("is-active") && !locked) startBed("question");
    else if (screens.results.classList.contains("is-active")) playFanfare(score, round.length || 10);
    else if (screens.start.classList.contains("is-active")) startBed("menu");
  }

  function controlOf(event, selector) {
    return event.target && event.target.closest && event.target.closest(selector);
  }

  function onFirstGesture(event) {
    if (gestureUsed || controlOf(event, "#mute-btn")) return;
    gestureUsed = true;
    if (!ensureAudio() || muted) return;
    if (controlOf(event, "#start-btn, #again-btn")) return;
    soundForScreen();
  }

  paintMute();
  document.addEventListener("pointerdown", onFirstGesture, true);
  document.addEventListener("keydown", onFirstGesture, true);
  document.addEventListener("click", onFirstGesture, true);

  muteBtn.addEventListener("click", function () {
    gestureUsed = true;
    muted = !muted;
    rememberMute();
    paintMute();
    if (muted) {
      stopBed();
      stopNodes(stingVoices);
      return;
    }
    ensureAudio();
    soundForScreen();
  });

  plateImg.draggable = false;

  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const swap = arr[i];
      arr[i] = arr[j];
      arr[j] = swap;
    }
    return arr;
  }

  function sample(list, count) {
    return shuffle(list).slice(0, count);
  }

  function showScreen(name) {
    Object.entries(screens).forEach(function (entry) {
      entry[1].classList.toggle("is-active", entry[0] === name);
    });
    window.scrollTo(0, 0);
  }

  function clearTimers() {
    clearTimeout(expireTimer);
    clearTimeout(feedbackTimer);
    cancelAnimationFrame(raf);
  }

  function externalLink(href, text) {
    const link = document.createElement("a");
    link.href = href;
    link.textContent = text;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  function buildCredits() {
    creditsList.replaceChildren();
    states.forEach(function (state) {
      state.plates.forEach(function (plate) {
        const item = document.createElement("li");
        const name = document.createElement("strong");
        name.textContent = state.name;
        item.append(name);
        item.append(document.createTextNode(" — " + plate.label + ". Photo: " + plate.author + ". "));
        if (plate.licenseUrl) {
          item.append(externalLink(plate.licenseUrl, plate.license));
        } else {
          item.append(document.createTextNode(plate.license));
        }
        item.append(document.createTextNode(". "));
        item.append(externalLink(plate.source, "Source"));
        if (plate.resized) item.append(document.createTextNode(" Resized for the web."));
        if (plate.modified) item.append(document.createTextNode(" " + plate.modified));
        creditsList.append(item);
      });
    });
  }

  function paintTimer(leftMs, limitMs) {
    const secondsLeft = Math.ceil(leftMs / 1000);
    timerFill.style.transform = "scaleX(" + (leftMs / limitMs) + ")";
    timer.classList.toggle("is-danger", leftMs > 0 && leftMs <= 4000);
    timerReadout.classList.toggle("is-danger-readout", leftMs > 0 && leftMs <= 4000);
    if (secondsLeft !== lastShownSecond) {
      lastShownSecond = secondsLeft;
      timerReadout.textContent = String(secondsLeft);
      timer.setAttribute("aria-valuenow", String(secondsLeft));
    }
  }

  function startClock(token) {
    const limitMs = secondsPerQuestion * 1000;
    const started = performance.now();
    lastShownSecond = null;
    paintTimer(limitMs, limitMs);
    expireTimer = setTimeout(function () {
      if (token !== activeToken) return;
      lockIn(null, true);
    }, limitMs);

    const frame = function (now) {
      if (token !== activeToken) return;
      const left = Math.max(0, limitMs - (now - started));
      paintTimer(left, limitMs);
      questionRush = left > 0 && left <= 4000;
      if (left > 0) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  function warm(src) {
    if (!src) return;
    const img = new Image();
    img.src = src;
  }

  function showQuestion() {
    clearTimers();
    activeToken += 1;
    const token = activeToken;
    locked = false;
    const question = round[qIndex];

    qLabel.textContent = "Plate " + (qIndex + 1) + " of " + round.length;
    scoreValue.textContent = String(score);
    statusEl.textContent = "";
    statusEl.className = "status";
    plateWindow.classList.remove("is-broken");
    plateImg.alt = "A United States license plate";
    plateImg.src = question.plate.image;
    warm(round[qIndex + 1] && round[qIndex + 1].plate.image);

    choicesEl.replaceChildren();
    question.choices.forEach(function (state) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "choice";
      button.textContent = state.name;
      button.addEventListener("click", function () {
        lockIn(state.name, false);
      });
      choicesEl.append(button);
    });

    live.textContent = qLabel.textContent + ". " + secondsPerQuestion + " seconds.";
    nextBtn.hidden = true;
    qLabel.focus({ preventScroll: true });
    questionRush = false;
    startBed("question");
    startClock(token);
  }

  function goNext() {
    if (nextBtn.hidden) return;
    nextBtn.hidden = true;
    qIndex += 1;
    if (qIndex >= round.length) showResults();
    else showQuestion();
  }

  function lockIn(pickedName, timedOut) {
    if (locked) return;
    locked = true;
    clearTimers();
    const question = round[qIndex];
    const correct = !timedOut && pickedName === question.state.name;
    question.outcome = correct ? "correct" : timedOut ? "timeout" : "wrong";
    question.pickedName = timedOut ? null : pickedName;
    if (correct) score += 1;
    scoreValue.textContent = String(score);
    if (timedOut) {
      lastShownSecond = 0;
      timerReadout.textContent = "0";
      timer.setAttribute("aria-valuenow", "0");
      timerFill.style.transform = "scaleX(0)";
      timer.classList.add("is-danger");
      timerReadout.classList.add("is-danger-readout");
    }

    choicesEl.querySelectorAll("button").forEach(function (button) {
      button.disabled = true;
      if (button.textContent === question.state.name) button.classList.add("is-correct");
      else if (!timedOut && button.textContent === pickedName) button.classList.add("is-wrong");
    });

    let message;
    if (correct) message = "Correct — " + question.state.name;
    else if (timedOut) message = "Time's up — it's " + question.state.name;
    else message = "Not quite — it's " + question.state.name;
    statusEl.textContent = message;
    statusEl.classList.add(correct ? "is-good" : "is-bad");
    live.textContent = message;
    plateImg.alt = question.state.name + " license plate";
    stopBed();
    questionRush = false;
    if (correct) playHorn();
    else playSiren();

    nextBtn.textContent = qIndex + 1 >= round.length ? "See results" : "Next";
    nextBtn.hidden = false;
    nextBtn.focus({ preventScroll: true });
    nextBtn.scrollIntoView({ block: "nearest" });
  }

  const RESULT_TIERS = [
    {
      titles: ["Did you even leave the driveway?", "Check engine light is ON!"],
      vehicle: "tow",
    },
    {
      titles: ["Uh oh... back to driving school!", "Learner's permit revoked!"],
      vehicle: "beater",
    },
    {
      titles: ["Stuck in traffic!", "You took a wrong turn somewhere..."],
      vehicle: "compact",
    },
    {
      titles: ["Getting your learner's permit!", "Halfway to your destination!"],
      vehicle: "sedan",
    },
    {
      titles: ["Cruising along!", "Not bad, Sunday driver!"],
      vehicle: "cruiser",
    },
    {
      titles: ["Highway hero!", "You've got the open road down!"],
      vehicle: "sport",
    },
    {
      titles: ["Plate spotting pro!", "So close! You're a seasoned road warrior!"],
      vehicle: "muscle",
    },
    {
      titles: ["Amazing! Let's go on a road trip!", "Coast to coast champion!"],
      vehicle: "convertible",
    },
  ];

  function wheel(cx, cy) {
    return '<circle cx="' + cx + '" cy="' + cy + '" r="11" fill="#243044"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="4.5" fill="#d5dde3"/>';
  }

  function resultVehicleSvg(kind) {
    const wheels = wheel(40, 52) + wheel(122, 52);
    let body = "";
    if (kind === "tow") {
      body = wheels +
        '<path d="M18 46 V36 H78 V28 H108 L124 36 H150 V46 H136 V50 H108 V46 H54 V50 H28 V46 H22 Q16 46 18 42Z" fill="#f2c14e"/>' +
        '<path d="M78 28 V14 H108 V28" fill="#e0a82a"/>' +
        '<path d="M108 16 H148" stroke="#5c5344" stroke-width="3"/>' +
        '<path d="M146 16 V28" stroke="#5c5344" stroke-width="3"/>' +
        '<circle cx="146" cy="32" r="4" fill="none" stroke="#243044" stroke-width="2"/>' +
        '<path d="M28 30 H68 V40 H28Z" fill="#d7f1ff"/>' +
        '<rect x="150" y="36" width="6" height="5" fill="#ffe7a3"/>';
    } else if (kind === "beater") {
      body = wheel(44, 52) + wheel(112, 52) +
        '<path d="M16 44 L24 34 H48 L58 24 H96 L108 34 H140 V44 H128 V48 H98 V44 H58 V48 H32 V44 H22Z" fill="#8a8f6a"/>' +
        '<path d="M62 26 H92 L100 34 H58Z" fill="#c9d7c2"/>' +
        '<path d="M70 38 H92 L96 42 H68Z" fill="#6d6248"/>' +
        '<rect x="20" y="36" width="8" height="6" fill="#c4492a"/>';
    } else if (kind === "compact") {
      body = wheel(46, 52) + wheel(110, 52) +
        '<path d="M22 44 L30 34 H52 L66 22 H108 L122 34 H142 V44 H126 V48 H96 V44 H62 V48 H36 V44 H26Z" fill="#f08a3c"/>' +
        '<path d="M68 24 H104 L114 34 H64Z" fill="#d7f1ff"/>';
    } else if (kind === "sedan") {
      body = wheels +
        '<path d="M14 44 L20 34 H52 L66 20 H112 L126 34 H152 V44 H136 V48 H108 V44 H54 V48 H28 V44 H20Z" fill="#3d7ee0"/>' +
        '<path d="M70 22 H108 L118 34 H66Z" fill="#d7f1ff"/>' +
        '<path d="M90 22 V34" stroke="#24579e" stroke-width="2"/>';
    } else if (kind === "cruiser") {
      body = wheel(38, 52) + wheel(126, 52) +
        '<path d="M12 44 L18 34 H46 L58 20 H118 L132 32 H156 V44 H142 V48 H112 V44 H52 V48 H26 V44 H18Z" fill="#2f9e8f"/>' +
        '<path d="M62 22 H112 L124 34 H58Z" fill="#d7f1ff"/>' +
        '<path d="M58 16 H120" stroke="#1d6e64" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M86 22 V34 M102 22 V34" stroke="#1d6e64" stroke-width="2"/>';
    } else if (kind === "sport") {
      body = wheel(42, 52) + wheel(124, 52) +
        '<path d="M10 46 L18 36 H48 L64 24 H112 L132 34 H158 V44 H140 V48 H110 V44 H56 V48 H28 V44 H16Z" fill="#e23d3d"/>' +
        '<path d="M68 26 H108 L122 36 H62Z" fill="#d7f1ff"/>' +
        '<path d="M8 30 H28 L24 36 H12Z" fill="#9d2b2b"/>';
    } else if (kind === "muscle") {
      body = wheel(40, 54) + wheel(126, 54) +
        '<path d="M8 46 L14 34 H44 L58 24 H116 L136 34 H162 V46 H144 V50 H112 V46 H54 V50 H26 V46 H14Z" fill="#f08a24"/>' +
        '<path d="M14 34 H44 L40 28 H22Z" fill="#c45e10"/>' +
        '<path d="M62 26 H110 L124 36 H58Z" fill="#d7f1ff"/>' +
        '<path d="M30 40 H150" stroke="#ffe1b0" stroke-width="3"/>' +
        '<path d="M8 28 H26 L22 34 H12Z" fill="#c45e10"/>';
    } else {
      body = wheel(42, 54) + wheel(124, 54) +
        '<path d="M12 46 L20 36 H50 L62 28 H108 L122 36 H158 V46 H140 V50 H110 V46 H56 V50 H28 V46 H18Z" fill="#ffe14a"/>' +
        '<path d="M64 30 H104 L114 38 H60Z" fill="#fff6c8"/>' +
        '<path d="M66 28 H106" stroke="#e0b42a" stroke-width="3"/>' +
        '<circle cx="42" cy="54" r="4.5" fill="#fff"/>' +
        '<circle cx="124" cy="54" r="4.5" fill="#fff"/>' +
        '<rect x="152" y="38" width="6" height="5" fill="#fff"/>';
    }
    return '<svg viewBox="0 0 168 68" aria-hidden="true">' + body + "</svg>";
  }

  function scoreOnTenScale(correctCount, total) {
    if (total === 10) return correctCount;
    if (!total) return 0;
    return Math.max(0, Math.min(10, Math.round((correctCount * 10) / total)));
  }

  function tierForScore(correctCount, total) {
    const n = scoreOnTenScale(correctCount, total);
    if (n <= 0) return RESULT_TIERS[0];
    if (n === 1) return RESULT_TIERS[1];
    if (n <= 3) return RESULT_TIERS[2];
    if (n <= 5) return RESULT_TIERS[3];
    if (n === 6) return RESULT_TIERS[4];
    if (n <= 8) return RESULT_TIERS[5];
    if (n === 9) return RESULT_TIERS[6];
    return RESULT_TIERS[7];
  }

  function showResults() {
    clearTimers();
    stopBed();
    stopNodes(stingVoices);
    const total = round.length;
    playFanfare(score, total);
    const tier = tierForScore(score, total);
    const title = tier.titles[Math.floor(Math.random() * tier.titles.length)];
    scoreBig.textContent = String(score);
    document.querySelector(".score-of").textContent = "/" + total;
    resultVehicle.innerHTML = resultVehicleSvg(tier.vehicle);
    resultTitle.textContent = title;
    resultSub.textContent = "";

    const named = round.filter(function (q) { return q.outcome === "correct"; });
    namedLine.textContent = named.length
      ? "Named: " + named.map(function (q) { return q.state.name; }).join(", ")
      : "";

    missedWrap.replaceChildren();
    const missed = round.filter(function (q) { return q.outcome !== "correct"; });
    const heading = document.createElement("h3");
    heading.textContent = missed.length ? "Missed plates" : "Missed plates";
    missedWrap.append(heading);

    if (!missed.length) {
      const sweep = document.createElement("p");
      sweep.className = "sweep";
      sweep.textContent = "You didn’t miss a plate.";
      missedWrap.append(sweep);
    } else {
      missed.forEach(function (question) {
        const card = document.createElement("article");
        card.className = "miss";
        const img = document.createElement("img");
        img.src = question.plate.image;
        img.alt = question.state.name + " license plate";
        const body = document.createElement("div");
        const kicker = document.createElement("p");
        kicker.className = "miss-kicker";
        kicker.textContent = "Correct answer";
        const name = document.createElement("h3");
        name.textContent = question.state.name;
        const detail = document.createElement("p");
        detail.textContent = question.outcome === "timeout"
          ? "Time ran out."
          : "You chose " + question.pickedName + ".";
        body.append(kicker, name, detail);
        card.append(img, body);
        missedWrap.append(card);
      });
    }

    showScreen("results");
    live.textContent = "Game over. Score " + score + " of " + total + ". " + title;
    againBtn.focus();
  }

  function platePool() {
    const pool = [];
    states.forEach(function (state) {
      state.plates.forEach(function (plate) {
        pool.push({ state: state, plate: plate });
      });
    });
    return pool;
  }

  function startRound() {
    clearTimers();
    const deck = sample(platePool(), questionsPerGame);
    round = deck.map(function (item) {
      const state = item.state;
      const distractors = sample(
        states.filter(function (other) { return other.id !== state.id; }),
        choiceCount - 1
      );
      return {
        state: state,
        plate: item.plate,
        choices: shuffle([state].concat(distractors)),
        outcome: null,
        pickedName: null,
      };
    });
    qIndex = 0;
    score = 0;
    showScreen("game");
    showQuestion();
  }

  function quitToStart() {
    clearTimers();
    activeToken += 1;
    questionRush = false;
    nextBtn.hidden = true;
    showScreen("start");
    startBed("menu");
    live.textContent = "Round ended.";
  }

  document.getElementById("quit-btn").addEventListener("click", quitToStart);
  startBtn.addEventListener("click", startRound);
  againBtn.addEventListener("click", startRound);
  menuBtn.addEventListener("click", quitToStart);
  nextBtn.addEventListener("click", goNext);

  document.addEventListener("keydown", function (event) {
    if (nextBtn.hidden || creditsDialog.open) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target === nextBtn) return;
    event.preventDefault();
    goNext();
  });

  document.addEventListener("keydown", function (event) {
    if (!screens.game.classList.contains("is-active") || locked) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const n = Number(event.key);
    const buttons = choicesEl.querySelectorAll("button");
    if (n >= 1 && n <= buttons.length) {
      event.preventDefault();
      buttons[n - 1].click();
    }
  });

  plateImg.addEventListener("error", function () {
    if (!plateImg.getAttribute("src")) return;
    plateWindow.classList.add("is-broken");
    if (!locked && statusEl.textContent === "") {
      statusEl.textContent = "This photo didn’t load. Take your best guess.";
    }
  });

  document.getElementById("credits-btn").addEventListener("click", function () {
    if (typeof creditsDialog.showModal === "function") creditsDialog.showModal();
  });
  document.getElementById("credits-close").addEventListener("click", function () {
    creditsDialog.close();
  });

  fetch("data/plates.json")
    .then(function (response) {
      if (!response.ok) throw new Error("Could not load plates.json");
      return response.json();
    })
    .then(function (data) {
      const settings = data.settings || {};
      questionsPerGame = settings.questionsPerGame || 10;
      secondsPerQuestion = settings.secondsPerQuestion || 12;
      choiceCount = settings.choices || 4;
      states = data.states || [];
      const poolCount = states.reduce(function (n, state) { return n + state.plates.length; }, 0);
      if (poolCount < questionsPerGame || states.length < choiceCount) {
        throw new Error("Not enough plates in the deck");
      }
      const ids = new Set();
      states.forEach(function (state) {
        if (!state.id || !state.name || !state.plates || !state.plates.length) {
          throw new Error("A state is missing its plate list");
        }
        if (ids.has(state.id)) throw new Error("Duplicate state " + state.id);
        ids.add(state.id);
        state.plates.forEach(function (plate) {
          if (!plate.image || !plate.author || !plate.license || !plate.source) {
            throw new Error("A plate is missing credit info");
          }
        });
      });

      document.getElementById("stat-questions").textContent = String(questionsPerGame);
      document.getElementById("stat-seconds").textContent = String(secondsPerQuestion);
      document.getElementById("stat-choices").textContent = String(choiceCount);
      timer.setAttribute("aria-valuemax", String(secondsPerQuestion));
      buildCredits();
      startStatus.textContent = "";
      startBtn.disabled = false;
    })
    .catch(function () {
      startStatus.textContent = "Couldn’t load the plate deck. Serve this folder with a local web server (a file:// page can’t fetch the data) and reload.";
      startStatus.classList.add("is-bad");
    });
})();
