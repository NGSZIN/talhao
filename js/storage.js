(function (global) {
  "use strict";

  var KEYS = {
    DATA: "planner-v1",
    USD: "planner-usd-v1",
    USER: "planner-user-v1",
    NOTIF: "planner-notif-day",
    RUSH: "planner-rush-v1",
    LASTBK: "talhao-ultimo-backup"
  };

  var state = {
    tasks: [],
    habits: [],
    notes: {},
    deadlines: [],
    thoughts: [],
    workouts: [],
    finances: [],
    trainGoal: 3
  };

  var userName = "";

  function goodGoal(n) {
    return typeof n === "number" && n >= 1 && n <= 14;
  }
  var rushMode = false;

  try {
    var raw = localStorage.getItem(KEYS.DATA);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        state = {
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
          habits: Array.isArray(parsed.habits) ? parsed.habits : [],
          notes: parsed.notes && typeof parsed.notes === "object" ? parsed.notes : {},
          deadlines: Array.isArray(parsed.deadlines) ? parsed.deadlines : [],
          thoughts: Array.isArray(parsed.thoughts) ? parsed.thoughts : [],
          workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],
          finances: Array.isArray(parsed.finances) ? parsed.finances : [],
          trainGoal: goodGoal(parsed.trainGoal) ? parsed.trainGoal : 3
        };
      }
    }
    var savedUser = localStorage.getItem(KEYS.USER);
    if (savedUser) userName = savedUser.trim();
    if (localStorage.getItem(KEYS.RUSH) === "1") rushMode = true;
  } catch (e) {}

  function $(id) {
    return document.getElementById(id);
  }

  function save() {
    try {
      localStorage.setItem(KEYS.DATA, JSON.stringify(state));
    } catch (e) {}
  }

  function setUserName(name) {
    userName = (name || "").trim();
    try {
      if (userName) localStorage.setItem(KEYS.USER, userName);
      else localStorage.removeItem(KEYS.USER);
    } catch (e) {}
  }

  function getUserName() {
    return userName;
  }

  function setRushMode(val) {
    rushMode = Boolean(val);
    try {
      localStorage.setItem(KEYS.RUSH, rushMode ? "1" : "0");
    } catch (e) {}
  }

  function getLastBackup() {
    try {
      return localStorage.getItem(KEYS.LASTBK) || "";
    } catch (e) {
      return "";
    }
  }

  function getRushMode() {
    return rushMode;
  }

  function iso(d) {
    return (
      d.getFullYear() +
      "-" +
      String(d.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(d.getDate()).padStart(2, "0")
    );
  }

  function fd(s) {
    var a = s.split("-");
    return a[2] + "/" + a[1] + "/" + a[0];
  }

  function parseDate(s) {
    var a = s.split("-");
    return new Date(+a[0], +a[1] - 1, +a[2]);
  }

  function monday(d) {
    var x = new Date(d);
    var w = (x.getDay() + 6) % 7;
    x.setDate(x.getDate() - w);
    return x;
  }

  function weekDates(selectedStr) {
    var m = monday(parseDate(selectedStr));
    var arr = [];
    for (var i = 0; i < 7; i++) {
      var d = new Date(m);
      d.setDate(m.getDate() + i);
      arr.push(d);
    }
    return arr;
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function esc(str) {
    var div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function diffDays(dueStr) {
    var now = new Date();
    var todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var dueMid = parseDate(dueStr);
    return Math.round((dueMid - todayMid) / 86400000);
  }

  var todayS = iso(new Date());

  function showBkMsg(txt, isErr) {
    var el = $("bk-msg");
    if (!el) return;
    el.textContent = txt;
    el.style.color = isErr ? "var(--err)" : "var(--ac)";
    el.hidden = false;
    clearTimeout(el._t);
    el._t = setTimeout(function () {
      el.hidden = true;
    }, 5000);
  }

  function initBackup(callbacks) {
    $("exp-json").onclick = function () {
      var payload = {
        app: "Talhão",
        version: 3,
        exportedAt: new Date().toISOString(),
        userName: userName,
        data: state
      };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "talhao-backup-" + iso(new Date()) + ".json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      try {
        localStorage.setItem(KEYS.LASTBK, payload.exportedAt);
      } catch (e) {}
      showBkMsg("Backup salvo! Procure o arquivo " + a.download + " em Downloads (ou Arquivos, no iPhone).");
      if (callbacks && typeof callbacks.onExport === "function") callbacks.onExport();
    };

    $("imp-json").onclick = function () {
      $("imp-file").click();
    };

    $("imp-file").onchange = function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        try {
          var raw = JSON.parse(ev.target.result);
          var imported = raw && raw.data ? raw.data : raw;
          if (
            !imported ||
            !Array.isArray(imported.tasks) ||
            !Array.isArray(imported.habits) ||
            typeof imported.notes !== "object" ||
            imported.notes === null
          ) {
            throw new Error("Formato inválido");
          }
          if (!confirm("Isso substituirá seus dados atuais pelos dados do backup. Deseja continuar?")) {
            return;
          }
          state.tasks = imported.tasks;
          state.habits = imported.habits;
          state.notes = imported.notes;
          state.deadlines = Array.isArray(imported.deadlines) ? imported.deadlines : [];
          state.thoughts = Array.isArray(imported.thoughts) ? imported.thoughts : [];
          state.workouts = Array.isArray(imported.workouts) ? imported.workouts : [];
          state.finances = Array.isArray(imported.finances) ? imported.finances : [];
          state.trainGoal = goodGoal(imported.trainGoal) ? imported.trainGoal : 3;
          save();

          if (raw && typeof raw.userName === "string" && raw.userName.trim()) {
            setUserName(raw.userName);
          }
          if (callbacks && typeof callbacks.onRestore === "function") {
            callbacks.onRestore();
          }
          showBkMsg(
            "Backup importado! (" +
              state.deadlines.length +
              " prazos, " +
              state.tasks.length +
              " tarefas, " +
              state.thoughts.length +
              " pensamentos, " +
              state.workouts.length +
              " treinos, " +
              state.finances.length +
              " lançamentos)"
          );
        } catch (err) {
          showBkMsg("Arquivo inválido. Selecione um backup JSON válido do Talhão.", true);
        } finally {
          $("imp-file").value = "";
        }
      };
      reader.readAsText(file);
    };
  }

  global.PlannerStore = {
    KEYS: KEYS,
    state: state,
    todayS: todayS,
    selectedDate: todayS,
    focusTaskId: null,
    $: $,
    save: save,
    getUserName: getUserName,
    setUserName: setUserName,
    getRushMode: getRushMode,
    getLastBackup: getLastBackup,
    setRushMode: setRushMode,
    iso: iso,
    fd: fd,
    parseDate: parseDate,
    weekDates: weekDates,
    monday: monday,
    uid: uid,
    esc: esc,
    diffDays: diffDays,
    initBackup: initBackup
  };
})(window);
