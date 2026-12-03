(function (global) {
  "use strict";

  /* Boas-vindas para alunos novos + lembrete de backup */
  var Store = global.PlannerStore;
  var $ = Store.$;
  var S = Store.state;

  var KEY_SEEN = "talhao-boasvindas-v1";
  var KEY_BK_SNOOZE = "talhao-bk-lembrete";
  var DIAS_LEMBRETE = 7;

  var step = 0;
  var onDone = null;

  function lsGet(k) {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  }
  function lsSet(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch (e) {}
  }

  function showStep(n) {
    var steps = document.querySelectorAll(".wl-step");
    step = Math.max(0, Math.min(steps.length - 1, n));
    steps.forEach(function (el, i) {
      el.hidden = i !== step;
    });
    document.querySelectorAll(".wl-dots i").forEach(function (d, i) {
      d.classList.toggle("on", i === step);
    });
    $("wl-back").hidden = step === 0;
    $("wl-next").textContent = step === steps.length - 1 ? "Começar 🌱" : "Próximo";
    $("wl-skip").hidden = step === steps.length - 1;
    var box = document.querySelectorAll(".wl-step")[step];
    if (box) box.scrollTop = 0;
  }

  function open(startStep) {
    $("wl-name").value = Store.getUserName();
    $("welcome").hidden = false;
    document.body.classList.add("wl-open");
    showStep(startStep || 0);
    var focusEl = step === 0 ? $("wl-name") : $("wl-next");
    setTimeout(function () {
      if (step !== 0 || !matchMedia("(max-width: 600px)").matches) focusEl.focus();
    }, 50);
  }

  function close() {
    var nm = $("wl-name").value.trim();
    if (nm) Store.setUserName(nm);
    $("welcome").hidden = true;
    document.body.classList.remove("wl-open");
    lsSet(KEY_SEEN, "1");
    if (onDone) onDone();
  }

  function next() {
    var total = document.querySelectorAll(".wl-step").length;
    if (step >= total - 1) close();
    else showStep(step + 1);
  }

  /* ---------- Lembrete de backup ---------- */

  function dataCount() {
    return (
      S.tasks.length +
      S.deadlines.length +
      S.thoughts.length +
      S.workouts.length +
      S.finances.length +
      S.habits.length
    );
  }

  function daysSince(isoStr) {
    if (!isoStr) return null;
    var t = Date.parse(isoStr);
    if (isNaN(t)) return null;
    return Math.floor((Date.now() - t) / 86400000);
  }

  function renderBackupStatus() {
    var last = Store.getLastBackup();
    var d = daysSince(last);
    var el = $("bk-status");
    var n = dataCount();

    if (d === null) {
      el.textContent = n
        ? "Você ainda não fez nenhum backup neste aparelho."
        : "Nenhum backup ainda. Quando começar a usar, exporte de vez em quando.";
      el.className = "bk-status" + (n ? " warn" : "");
    } else {
      el.textContent =
        "Último backup: " + (d === 0 ? "hoje" : d === 1 ? "ontem" : "há " + d + " dias") + ".";
      el.className = "bk-status" + (d >= DIAS_LEMBRETE ? " warn" : " ok");
    }

    /* Faixa no topo do Início: só se houver dados e o backup estiver velho */
    var banner = $("bk-banner");
    var snooze = lsGet(KEY_BK_SNOOZE);
    var needs = n >= 3 && (d === null || d >= DIAS_LEMBRETE) && snooze !== Store.todayS;
    banner.hidden = !needs;
    if (needs) {
      $("bk-banner-tx").textContent =
        d === null
          ? "Seus dados ficam só neste aparelho e você ainda não fez backup."
          : "Faz " + d + " dias desde o seu último backup.";
    }
  }

  function init(opts) {
    onDone = opts && opts.onDone;

    $("wl-next").onclick = next;
    $("wl-back").onclick = function () {
      showStep(step - 1);
    };
    $("wl-skip").onclick = close;
    $("wl-name").onkeydown = function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        next();
      }
    };
    $("welcome").onkeydown = function (e) {
      if (e.key === "Escape") close();
    };
    $("wl-import").onclick = function () {
      close();
      $("imp-file").click();
    };
    $("help-btn").onclick = function () {
      open(0);
    };
    $("bk-help").onclick = function () {
      open(2);
    };
    $("bk-banner-exp").onclick = function () {
      $("exp-json").click();
    };
    $("bk-banner-later").onclick = function () {
      lsSet(KEY_BK_SNOOZE, Store.todayS);
      renderBackupStatus();
    };
    $("go-rush").onclick = function () {
      close();
      location.hash = "planner";
      Store.setRushMode(true);
      if (opts && opts.onRush) opts.onRush();
      window.scrollTo(0, 0);
    };

    renderBackupStatus();
    if (lsGet(KEY_SEEN) !== "1") open(0);
  }

  global.PlannerWelcome = {
    init: init,
    open: open,
    renderBackupStatus: renderBackupStatus
  };
})(window);
