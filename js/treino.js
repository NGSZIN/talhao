(function (global) {
  "use strict";

  var Store = global.PlannerStore;
  var $ = Store.$;
  var S = Store.state;

  var WD = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
  var ICON = {
    "Musculação": "🏋️",
    Corrida: "🏃",
    Caminhada: "🚶",
    Bike: "🚴",
    Futebol: "⚽",
    Funcional: "🤸",
    Alongamento: "🧘",
    Outro: "💪"
  };

  var editId = null; /* treino em edição */

  /* Segunda-feira da semana exibida */
  var weekStart = Store.monday(new Date());

  function weekKeys() {
    var keys = [];
    for (var i = 0; i < 7; i++) {
      var d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      keys.push(Store.iso(d));
    }
    return keys;
  }

  function fmtMins(m) {
    if (m < 60) return m + " min";
    var h = Math.floor(m / 60);
    var r = m % 60;
    return h + " h" + (r ? " " + String(r).padStart(2, "0") : "");
  }

  function weekLabel(keys) {
    var thisMonday = Store.iso(Store.monday(new Date()));
    if (keys[0] === thisMonday) return "Esta semana";
    var a = Store.parseDate(keys[0]);
    var b = Store.parseDate(keys[6]);
    var o = { day: "numeric", month: "short" };
    return a.toLocaleDateString("pt-BR", o) + " – " + b.toLocaleDateString("pt-BR", o);
  }

  function render() {
    var keys = weekKeys();
    var inWeek = S.workouts.filter(function (w) {
      return keys.indexOf(w.date) >= 0;
    });

    $("tr-week-lbl").textContent = weekLabel(keys);

    /* Faixa dos 7 dias */
    $("tr-days").innerHTML = keys
      .map(function (k, i) {
        var dayW = inWeek.filter(function (w) {
          return w.date === k;
        });
        var mins = dayW.reduce(function (t, w) {
          return t + w.min;
        }, 0);
        var cls = "tr-day" + (dayW.length ? " on" : "") + (k === Store.todayS ? " today" : "");
        return (
          '<div class="' + cls + '" title="' + Store.fd(k) + '">' +
          "<span>" + WD[i] + "</span>" +
          "<b>" + (dayW.length ? ICON[dayW[0].type] || "💪" : Store.parseDate(k).getDate()) + "</b>" +
          "<small>" + (mins ? mins + "′" : "") + "</small>" +
          "</div>"
        );
      })
      .join("");

    /* Números da semana */
    var total = inWeek.reduce(function (t, w) {
      return t + w.min;
    }, 0);
    var active = keys.filter(function (k) {
      return inWeek.some(function (w) {
        return w.date === k;
      });
    }).length;
    $("tr-count").textContent = inWeek.length;
    $("tr-mins").textContent = fmtMins(total);
    $("tr-active").textContent = active + "/7";

    /* Meta semanal */
    var goal = S.trainGoal;
    $("tr-goal").textContent = goal;
    var pct = Math.min(100, Math.round((inWeek.length / goal) * 100));
    $("tr-prog").style.width = pct + "%";
    var left = goal - inWeek.length;
    $("tr-progtx").textContent =
      left > 0
        ? inWeek.length + " de " + goal + " treinos · faltam " + left
        : "Meta batida! " + inWeek.length + " de " + goal + " treinos 🎉";

    /* Lista */
    var list = inWeek.slice().sort(function (a, b) {
      return a.date < b.date ? 1 : a.date > b.date ? -1 : b.created - a.created;
    });
    if (!list.length) {
      $("tr-list").innerHTML =
        '<div class="empty">Nenhum treino nesta semana. Até 15 minutos de caminhada contam!</div>';
      return;
    }
    $("tr-list").innerHTML = list
      .map(function (w) {
        var d = Store.parseDate(w.date);
        var wd = d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
        return (
          '<div class="t tr-item' + (w.id === editId ? " editing" : "") + '">' +
          '<div class="tr-ic" aria-hidden="true">' + (ICON[w.type] || "💪") + "</div>" +
          '<div class="tr-info"><b>' + Store.esc(w.type) + "</b>" +
          '<div class="tr-meta">' + wd + ", " + Store.fd(w.date).slice(0, 5) + " · " + fmtMins(w.min) +
          " · " + Store.esc(w.int) + "</div>" +
          (w.note ? '<div class="tr-note">' + Store.esc(w.note) + "</div>" : "") +
          "</div>" +
          '<button type="button" class="x" data-tr-edit="' + w.id + '" title="Editar treino" aria-label="Editar treino">✎</button>' +
          '<button type="button" class="x" data-tr-x="' + w.id + '" title="Excluir treino" aria-label="Excluir treino">×</button>' +
          "</div>"
        );
      })
      .join("");
  }

  function clearForm() {
    editId = null;
    $("tr-form").classList.remove("editing");
    $("tr-form-title").textContent = "Registrar treino";
    $("tr-submit").textContent = "Salvar treino";
    $("tr-cancel").hidden = true;
    $("tr-min").value = "";
    $("tr-note").value = "";
  }

  function startEdit(w) {
    editId = w.id;
    $("tr-type").value = w.type;
    $("tr-date").value = w.date;
    $("tr-min").value = w.min;
    $("tr-int").value = w.int;
    $("tr-note").value = w.note || "";
    $("tr-form").classList.add("editing");
    $("tr-form-title").textContent = "Editar treino";
    $("tr-submit").textContent = "Salvar alterações";
    $("tr-cancel").hidden = false;
    render();
    $("tr-form").closest(".card").scrollIntoView({ behavior: "smooth", block: "center" });
    $("tr-min").focus({ preventScroll: true });
  }

  function setGoal(n) {
    S.trainGoal = Math.max(1, Math.min(14, n));
    Store.save();
    render();
  }

  function init() {
    $("tr-date").value = Store.todayS;

    $("tr-form").onsubmit = function (e) {
      e.preventDefault();
      var min = parseInt($("tr-min").value, 10);
      var date = $("tr-date").value;
      if (!date || !(min > 0)) return;
      var editing = editId && S.workouts.find(function (x) {
        return x.id === editId;
      });
      if (editing) {
        editing.date = date;
        editing.type = $("tr-type").value;
        editing.min = Math.min(min, 600);
        editing.int = $("tr-int").value;
        editing.note = $("tr-note").value.trim();
        Store.save();
        weekStart = Store.monday(Store.parseDate(date));
        clearForm();
        render();
        return;
      }
      S.workouts.push({
        id: Store.uid(),
        date: date,
        type: $("tr-type").value,
        min: Math.min(min, 600),
        int: $("tr-int").value,
        note: $("tr-note").value.trim(),
        created: Date.now()
      });
      Store.save();
      /* Mostra a semana do treino salvo */
      weekStart = Store.monday(Store.parseDate(date));
      $("tr-min").value = "";
      $("tr-note").value = "";
      render();
    };

    $("tr-cancel").onclick = function () {
      clearForm();
      render();
    };
    $("tr-form").addEventListener("keydown", function (e) {
      if (e.key === "Escape" && editId) {
        clearForm();
        render();
      }
    });

    $("tr-list").onclick = function (e) {
      var ed = e.target.closest("[data-tr-edit]");
      if (ed) {
        var tw = S.workouts.find(function (x) {
          return x.id === ed.getAttribute("data-tr-edit");
        });
        if (tw) startEdit(tw);
        return;
      }
      var b = e.target.closest("[data-tr-x]");
      if (!b) return;
      var id = b.getAttribute("data-tr-x");
      var w = S.workouts.find(function (x) {
        return x.id === id;
      });
      if (!w || !confirm("Excluir o treino de " + w.type + " do dia " + Store.fd(w.date) + "?")) return;
      S.workouts = S.workouts.filter(function (x) {
        return x.id !== id;
      });
      if (editId === id) clearForm();
      Store.state.workouts = S.workouts;
      Store.save();
      render();
    };

    $("tr-prev").onclick = function () {
      weekStart.setDate(weekStart.getDate() - 7);
      render();
    };
    $("tr-next").onclick = function () {
      weekStart.setDate(weekStart.getDate() + 7);
      render();
    };
    $("tr-goal-dec").onclick = function () {
      setGoal(S.trainGoal - 1);
    };
    $("tr-goal-inc").onclick = function () {
      setGoal(S.trainGoal + 1);
    };

    render();
  }

  function reset() {
    clearForm();
    render();
  }

  global.PlannerTreino = { init: init, render: render, reset: reset };
})(window);
