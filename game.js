(function () {
  const screens = {
    start: document.getElementById("screen-start"),
    game: document.getElementById("screen-game"),
    results: document.getElementById("screen-results"),
  };

  const startBtn = document.getElementById("start-btn");
  const startStatus = document.getElementById("start-status");
  const howTo = document.getElementById("how-to");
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
  const resultTitle = document.getElementById("result-title");
  const resultSub = document.getElementById("result-sub");
  const namedLine = document.getElementById("named-line");
  const missedWrap = document.getElementById("missed-wrap");
  const againBtn = document.getElementById("again-btn");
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
    qLabel.focus({ preventScroll: true });
    startClock(token);
  }

  function lockIn(pickedName, timedOut) {
    if (locked) return;
    locked = true;
    clearTimers();
    const token = activeToken;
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

    feedbackTimer = setTimeout(function () {
      if (token !== activeToken) return;
      qIndex += 1;
      if (qIndex >= round.length) showResults();
      else showQuestion();
    }, correct ? 700 : 1250);
  }

  function resultCopy(correctCount, total) {
    if (correctCount === total) {
      return ["Perfect trip", "Every plate, named. The DMV would hire you."];
    }
    if (correctCount === 0) {
      return ["Pulled over", "None of them stuck. The road is still there."];
    }
    if (correctCount >= total - 2) {
      return ["Road scholar", "You named " + correctCount + " of " + total + "."];
    }
    if (correctCount >= Math.ceil(total / 2)) {
      return ["Solid drive", "You named " + correctCount + " of " + total + "."];
    }
    return ["Scenic detour", "You named " + correctCount + " of " + total + "."];
  }

  function showResults() {
    clearTimers();
    const total = round.length;
    const copy = resultCopy(score, total);
    scoreBig.textContent = String(score);
    document.querySelector(".score-of").textContent = "/" + total;
    resultTitle.textContent = copy[0];
    resultSub.textContent = copy[1];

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
    live.textContent = "Game over. Score " + score + " of " + total + ". " + copy[1];
    againBtn.focus();
  }

  function startRound() {
    clearTimers();
    const deck = sample(states, questionsPerGame);
    round = deck.map(function (state) {
      const plate = state.plates[Math.floor(Math.random() * state.plates.length)];
      const distractors = sample(
        states.filter(function (other) { return other.id !== state.id; }),
        choiceCount - 1
      );
      return {
        state: state,
        plate: plate,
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
    showScreen("start");
    live.textContent = "Round ended.";
  }

  document.getElementById("quit-btn").addEventListener("click", quitToStart);
  startBtn.addEventListener("click", startRound);
  againBtn.addEventListener("click", startRound);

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
      if (states.length < questionsPerGame || states.length < choiceCount) {
        throw new Error("Not enough states in the deck");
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
      howTo.textContent = questionsPerGame + " plates, drawn from all " + states.length
        + " states. " + choiceCount + " choices and " + secondsPerQuestion
        + " seconds on each one. If the clock hits zero, that plate is a miss. The state name is painted off the plate, so you have to know the art.";
      buildCredits();
      startStatus.textContent = "";
      startBtn.disabled = false;
    })
    .catch(function () {
      startStatus.textContent = "Couldn’t load the plate deck. Serve this folder with a local web server (a file:// page can’t fetch the data) and reload.";
      startStatus.classList.add("is-bad");
    });
})();
