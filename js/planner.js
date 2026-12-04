(function (global) {
  "use strict";

  var Store = global.PlannerStore;
  var $ = Store.$;
  var S = Store.state;

  var WD = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
  var COL = ["var(--lo)", "var(--md)", "var(--hi)"];

  /* Estado do cronômetro de sprint */
  var timerMins = 15;
  var timerSecLeft = 15 * 60;
  var timerRunning = false;
  var timerIv = null;

  /* Modelo pronto: dia de estudo para concurso (segue o método do Resumão).
     A chave interna continua "calc" para manter as tarefas já salvas. */
  var CALC_TPL = [
    { prio: 2, min: 25, text: "📖 Ler a página do Resumão{S} e sublinhar prazos, órgãos e penas" },
    { prio: 2, min: 20, text: "⚠️ Reler as pegadinhas{D} e explicar cada uma de cabeça" },
    { prio: 2, min: 20, text: "✅ Resolver as questões Certo ou Errado{D}, sem olhar o gabarito" },
    { prio: 1, min: 10, text: "🔎 Conferir o gabarito e anotar em Ideias cada erro e a página para rever" },
    { prio: 0, min: 5, text: "🧠 Revisão relâmpago: escrever de memória as palavras-chave do dia" }
  ];

  function addCalcTemplate() {
    var sel = Store.selectedDate;
    var tema = $("tpl-tema").value.trim();
    var sobre = tema ? " sobre " + tema : "";
    var de = tema ? " de " + tema : "";
    var firstId = null;
    CALC_TPL.forEach(function (b) {
      var id = Store.uid();
      if (!firstId) firstId = id;
      S.tasks.push({
        id: id,
        date: sel,
        text: b.text.replace("{S}", sobre).replace("{D}", de),
        done: false,
        prio: b.prio,
        min: b.min,
        tpl: "calc"
      });
    });
    $("tpl-tema").value = "";
    Store.focusTaskId = firstId;
    setTimerPreset(15);
    Store.save();
    render();
  }

  function sprintMins(t) {
    return t && [5, 15, 25, 45].indexOf(t.min) >= 0 ? t.min : null;
  }

  var editTask = null; /* tarefa em edição: { id, text, prio } */

  function editTaskHtml() {
    /* esc() não escapa aspas, necessárias dentro de value="" */
    var text = Store.esc(editTask.text).replace(/"/g, "&quot;");
    var options = [[2, "Alta"], [1, "Média"], [0, "Baixa"]]
      .map(function (o) {
        return '<option value="' + o[0] + '"' + (editTask.prio === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
      })
      .join("");
    return (
      '<div class="t t-edit">' +
      '<input type="text" data-ef="text" maxlength="120" aria-label="Texto da tarefa" value="' + text + '">' +
      '<select data-ef="prio" aria-label="Prioridade">' + options + "</select>" +
      '<button type="button" class="pri" data-t-save="1">Salvar</button>' +
      '<button type="button" class="sec" data-t-cancel="1">Cancelar</button>' +
      "</div>"
    );
  }

  function closeTaskEdit() {
    editTask = null;
    render();
  }

  function saveTaskEdit() {
    var text = editTask.text.trim();
    if (!text) return;
    S.tasks.forEach(function (t) {
      if (t.id === editTask.id) {
        t.text = text;
        t.prio = editTask.prio;
      }
    });
    Store.save();
    closeTaskEdit();
    updateTimerUI();
  }

  function playChime() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      var ctx = new Ctx();
      [523.25, 659.25, 783.99].forEach(function (freq, idx) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + idx * 0.18 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.18 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.18);
        osc.stop(ctx.currentTime + idx * 0.18 + 0.46);
      });
    } catch (e) {}
  }

  function formatClock(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function updateTimerUI() {
    $("timer-disp").textContent = formatClock(timerSecLeft);
    $("timer-start").textContent = timerRunning ? "⏸ Pausar" : "▶ Iniciar sprint";

    var fTask = Store.focusTaskId
      ? S.tasks.find(function (t) {
          return t.id === Store.focusTaskId;
        })
      : null;

    if (fTask) {
      $("timer-focus-lbl").innerHTML = "Focando em: <b>" + Store.esc(fTask.text) + "</b>";
    } else if (timerMins === 5) {
      $("timer-focus-lbl").textContent = "Pausa rápida para respirar e esticar o corpo";
    } else {
      $("timer-focus-lbl").textContent = "Clique em ▶ Focar numa prioridade abaixo ou dê play";
    }

    $("timer-presets")
      .querySelectorAll(".t-preset")
      .forEach(function (b) {
        b.classList.toggle("on", +b.dataset.min === timerMins);
      });
  }

  function stopTimer() {
    timerRunning = false;
    clearInterval(timerIv);
    timerIv = null;
    updateTimerUI();
  }

  function setTimerPreset(mins) {
    stopTimer();
    timerMins = mins;
    timerSecLeft = mins * 60;
    $("timer-done-banner").hidden = true;
    updateTimerUI();
  }

  function startTimer() {
    if (timerRunning) {
      stopTimer();
      return;
    }
    $("timer-done-banner").hidden = true;
    if (timerSecLeft <= 0) timerSecLeft = timerMins * 60;
    timerRunning = true;
    updateTimerUI();

    timerIv = setInterval(function () {
      timerSecLeft--;
      if (timerSecLeft <= 0) {
        timerSecLeft = 0;
        stopTimer();
        playChime();
        $("timer-done-banner").hidden = false;
        var fTask = Store.focusTaskId
          ? S.tasks.find(function (t) {
              return t.id === Store.focusTaskId && !t.done;
            })
          : null;
        $("timer-complete-task").hidden = !fTask;

        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("Sprint concluído!", {
            body: fTask
              ? "Você finalizou o bloco em: " + fTask.text
              : "Hora de fazer uma pausa ou escolher o próximo passo!"
          });
        }
      } else {
        $("timer-disp").textContent = formatClock(timerSecLeft);
      }
    }, 1000);
  }

  function renderRushMode() {
    var active = Store.getRushMode();
    var bar = $("rush-bar");
    var btn = $("rush-toggle");
    var desc = $("rush-desc");

    bar.classList.toggle("active", active);
    $("rush-view").hidden = !active;
    $("full-planner-view").hidden = active;

    if (active) {
      btn.textContent = "Sair do modo";
      btn.className = "sec";
      desc.textContent = "Ativo: distrações ocultas. Foque apenas nas 3 prioridades abaixo.";
    } else {
      btn.textContent = "Ativar";
      btn.className = "pri";
      desc.textContent =
        "Filtra só as 3 prioridades do dia e libera o timer de sprints curtos para você vencer a preguiça.";
      return;
    }

    var sel = Store.selectedDate;
    $("rush-day-lbl").textContent = sel === Store.todayS ? "hoje" : Store.fd(sel);

    var dayTasks = S.tasks.filter(function (t) {
      return t.date === sel;
    });
    var pending = dayTasks
      .filter(function (t) {
        return !t.done;
      })
      .sort(function (a, b) {
        return b.prio - a.prio;
      });
    var completed = dayTasks.filter(function (t) {
      return t.done;
    });

    var total = dayTasks.length;
    $("rush-prog").style.width = (total ? (completed.length / total) * 100 : 0) + "%";
    $("rush-progtx").textContent = total
      ? completed.length + " de " + total + " concluídas hoje"
      : "Nenhuma tarefa para este dia ainda";

    var tplDay = dayTasks.filter(function (t) {
      return t.tpl === "calc";
    });
    $("tpl-add").parentNode.hidden = tplDay.length > 0;
    $("tpl-box").querySelector(".tpl-head .sub").hidden = tplDay.length > 0;
    $("tpl-done").hidden = !tplDay.length;
    if (tplDay.length) {
      var feitos = tplDay.filter(function (t) {
        return t.done;
      }).length;
      $("tpl-done").textContent =
        feitos === tplDay.length
          ? "🎉 Dia completo! " + feitos + " de " + tplDay.length + " blocos feitos. Bom trabalho!"
          : feitos + " de " + tplDay.length + " blocos feitos. Toque em ▶ Focar e o timer já vem no tempo certo.";
    }

    var top3 = pending.slice(0, 3);
    var extraCount = Math.max(0, pending.length - 3);

    var html = "";
    if (top3.length) {
      html += top3
        .map(function (t) {
          var isFocused = Store.focusTaskId === t.id;
          return (
            '<div class="t">' +
            '<input type="checkbox" data-rc="' +
            t.id +
            '" title="Concluir prioridade">' +
            '<i class="dot" style="background:' +
            COL[t.prio] +
            '"></i>' +
            "<span>" +
            Store.esc(t.text) +
            (sprintMins(t) ? ' <small class="t-min">' + t.min + " min</small>" : "") +
            "</span>" +
            '<button type="button" class="mini" data-rfocus="' +
            t.id +
            '">' +
            (isFocused ? "⏱ Focando" : "▶ Focar") +
            "</button>" +
            "</div>"
          );
        })
        .join("");
    } else {
      html +=
        '<div class="empty">🎉 Nenhuma prioridade pendente! Adicione algo urgente acima ou envie um micro-passo do Radar de Prazos.</div>';
    }

    if (completed.length) {
      html += completed
        .slice(0, 3)
        .map(function (t) {
          return (
            '<div class="t done"><input type="checkbox" data-rc="' +
            t.id +
            '" checked><i class="dot" style="background:' +
            COL[t.prio] +
            '"></i><span>' +
            Store.esc(t.text) +
            "</span></div>"
          );
        })
        .join("");
    }

    $("rush-tasks").innerHTML = html;

    var hiddenNote = $("rush-hidden-note");
    if (extraCount > 0) {
      hiddenNote.hidden = false;
      hiddenNote.innerHTML =
        "<span>+" +
        extraCount +
        ' tarefa(s) secundária(s) oculta(s) para não sobrecarregar sua mente agora.</span><button type="button" class="mini" id="rush-show-all">Ver todas</button>';
      $("rush-show-all").onclick = function () {
        toggleRushMode(false);
      };
    } else {
      hiddenNote.hidden = true;
    }

    updateTimerUI();
  }

  function toggleRushMode(forceVal) {
    var next = typeof forceVal === "boolean" ? forceVal : !Store.getRushMode();
    Store.setRushMode(next);
    render();
  }

  function render() {
    var sel = Store.selectedDate;
    var d = Store.parseDate(sel);
    $("title").textContent = d.toLocaleDateString("pt-BR", { weekday: "long" });
    $("sub").textContent =
      d.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }) +
      (sel === Store.todayS ? " · hoje" : "");

    var wk = Store.weekDates(sel);
    var daysHtml = "";
    wk.forEach(function (x, i) {
      var k = Store.iso(x);
      var has = S.tasks.some(function (t) {
        return t.date === k && !t.done;
      });
      daysHtml +=
        '<button class="day' +
        (k === sel ? " sel" : "") +
        (k === Store.todayS ? " today" : "") +
        (has ? " has" : "") +
        '" data-d="' +
        k +
        '">' +
        WD[i] +
        "<b>" +
        x.getDate() +
        "</b><i></i></button>";
    });
    $("days").innerHTML = daysHtml;

    var ts = S.tasks
      .filter(function (t) {
        return t.date === sel;
      })
      .sort(function (a, b) {
        return a.done - b.done || b.prio - a.prio;
      });
    var done = ts.filter(function (t) {
      return t.done;
    }).length;
    $("prog").style.width = (ts.length ? (done / ts.length) * 100 : 0) + "%";
    $("progtx").textContent = ts.length ? done + " de " + ts.length + " concluídas" : "Nenhuma tarefa ainda";

    $("tasks").innerHTML = ts.length
      ? ts
          .map(function (t) {
            if (editTask && editTask.id === t.id) return editTaskHtml();
            return (
              '<div class="t' +
              (t.done ? " done" : "") +
              '"><input type="checkbox" data-c="' +
              t.id +
              '"' +
              (t.done ? " checked" : "") +
              '><i class="dot" style="background:' +
              COL[t.prio] +
              '"></i><span>' +
              Store.esc(t.text) +
              '</span><button class="x" data-e="' +
              t.id +
              '" title="Editar tarefa" aria-label="Editar tarefa">✎</button><button class="x" data-x="' +
              t.id +
              '" aria-label="Excluir">×</button></div>'
            );
          })
          .join("")
      : '<div class="empty">Adicione sua primeira tarefa do dia.</div>';

    var hh = S.habits.length
      ? '<div class="hrow"><div class="hname"></div><div class="hc">' +
        wk
          .map(function (x, i) {
            return "<label>" + WD[i][0] + "</label>";
          })
          .join("") +
        '</div><span style="width:18px"></span></div>'
      : "";
    hh += S.habits
      .map(function (b) {
        return (
          '<div class="hrow"><div class="hname">' +
          Store.esc(b.name) +
          '</div><div class="hc">' +
          wk
            .map(function (x) {
              var k = Store.iso(x);
              return (
                '<input type="checkbox" data-h="' +
                b.id +
                '" data-k="' +
                k +
                '"' +
                (b.days[k] ? " checked" : "") +
                ">"
              );
            })
            .join("") +
          '</div><button class="x" data-xh="' +
          b.id +
          '" aria-label="Excluir hábito">×</button></div>'
        );
      })
      .join("");
    $("habits").innerHTML = S.habits.length ? hh : '<div class="empty">Crie hábitos para acompanhar a semana.</div>';

    if (document.activeElement !== $("notes")) {
      $("notes").value = S.notes[sel] || "";
    }

    renderRushMode();
  }

  function addTask() {
    var v = $("nt").value.trim();
    if (!v) return;
    S.tasks.push({
      id: Store.uid(),
      date: Store.selectedDate,
      text: v,
      done: false,
      prio: +$("np").value
    });
    $("nt").value = "";
    Store.save();
    render();
  }

  function addRushTask() {
    var v = $("rush-nt").value.trim();
    if (!v) return;
    var id = Store.uid();
    S.tasks.push({
      id: id,
      date: Store.selectedDate,
      text: v,
      done: false,
      prio: 2
    });
    $("rush-nt").value = "";
    if (!Store.focusTaskId) Store.focusTaskId = id;
    Store.save();
    render();
  }

  function addHabit() {
    var v = $("nh").value.trim();
    if (!v) return;
    S.habits.push({ id: Store.uid(), name: v, days: {} });
    $("nh").value = "";
    Store.save();
    render();
  }

  function shiftWeek(n) {
    var d = Store.parseDate(Store.selectedDate);
    d.setDate(d.getDate() + n);
    Store.selectedDate = Store.iso(d);
    render();
  }

  function initPlanner() {
    $("timer-start").onclick = startTimer;
    $("timer-reset").onclick = function () {
      setTimerPreset(timerMins);
    };
    $("timer-presets").onclick = function (e) {
      var b = e.target.closest("[data-min]");
      if (b) setTimerPreset(+b.dataset.min);
    };
    $("timer-start-break").onclick = function () {
      Store.focusTaskId = null;
      setTimerPreset(5);
      startTimer();
    };
    $("timer-complete-task").onclick = function () {
      if (Store.focusTaskId) {
        S.tasks.forEach(function (t) {
          if (t.id === Store.focusTaskId) t.done = true;
        });
        Store.focusTaskId = null;
        Store.save();
        render();
        updateTimerUI();
      }
      $("timer-done-banner").hidden = true;
    };

    $("rush-toggle").onclick = function () {
      toggleRushMode();
    };
    $("rush-addt").onclick = addRushTask;
    $("tpl-add").onclick = addCalcTemplate;
    $("tpl-tema").onkeydown = function (e) {
      if (e.key === "Enter") addCalcTemplate();
    };
    $("rush-nt").onkeydown = function (e) {
      if (e.key === "Enter") addRushTask();
    };
    $("rush-tasks").onclick = function (e) {
      var rc = e.target.dataset.rc;
      var rf = e.target.dataset.rfocus;
      if (rc) {
        S.tasks.forEach(function (t) {
          if (t.id === rc) t.done = e.target.checked;
        });
        if (Store.focusTaskId === rc && e.target.checked) Store.focusTaskId = null;
        Store.save();
        render();
        return;
      }
      if (rf) {
        Store.focusTaskId = rf;
        var ftask = S.tasks.find(function (t) {
          return t.id === rf;
        });
        var fm = sprintMins(ftask);
        if (fm && fm !== timerMins) setTimerPreset(fm);
        else if (!fm && timerMins === 5) setTimerPreset(15);
        else updateTimerUI();
        renderRushMode();
        if (!timerRunning) startTimer();
      }
    };

    $("addt").onclick = addTask;
    $("addh").onclick = addHabit;
    $("nt").onkeydown = function (e) {
      if (e.key === "Enter") addTask();
    };
    $("nh").onkeydown = function (e) {
      if (e.key === "Enter") addHabit();
    };
    $("days").onclick = function (e) {
      var b = e.target.closest("[data-d]");
      if (b) {
        Store.selectedDate = b.dataset.d;
        render();
      }
    };
    $("prev").onclick = function () {
      shiftWeek(-7);
    };
    $("next").onclick = function () {
      shiftWeek(7);
    };

    $("tasks").onclick = function (e) {
      var c = e.target.dataset.c;
      var x = e.target.dataset.x;
      var ed = e.target.dataset.e;
      if (e.target.dataset.tSave) return saveTaskEdit();
      if (e.target.dataset.tCancel) return closeTaskEdit();
      if (ed) {
        var task = S.tasks.find(function (t) {
          return t.id === ed;
        });
        if (task) {
          editTask = { id: task.id, text: task.text, prio: task.prio };
          render();
          $("tasks").querySelector('[data-ef="text"]').focus();
        }
        return;
      }
      if (c) {
        S.tasks.forEach(function (t) {
          if (t.id === c) t.done = e.target.checked;
        });
        Store.save();
        render();
      }
      if (x) {
        var doomed = S.tasks.find(function (t) {
          return t.id === x;
        });
        if (!doomed || !confirm('Excluir a tarefa "' + doomed.text + '"?')) return;
        S.tasks = S.tasks.filter(function (t) {
          return t.id !== x;
        });
        if (Store.focusTaskId === x) Store.focusTaskId = null;
        Store.save();
        render();
      }
    };

    $("habits").onclick = function (e) {
      var h = e.target.dataset.h;
      var k = e.target.dataset.k;
      var x = e.target.dataset.xh;
      if (h) {
        S.habits.forEach(function (b) {
          if (b.id === h) {
            if (e.target.checked) b.days[k] = 1;
            else delete b.days[k];
          }
        });
        Store.save();
      }
      if (x) {
        var habit = S.habits.find(function (b) {
          return b.id === x;
        });
        if (!habit || !confirm('Excluir o hábito "' + habit.name + '" e todas as marcações dele?')) return;
        S.habits = S.habits.filter(function (b) {
          return b.id !== x;
        });
        Store.save();
        render();
      }
    };

    /* Edição de tarefa: guarda o digitado e trata Enter / Esc */
    $("tasks").oninput = function (e) {
      var field = e.target.dataset.ef;
      if (editTask && field) editTask[field] = field === "prio" ? +e.target.value : e.target.value;
    };
    $("tasks").onkeydown = function (e) {
      if (!editTask || !e.target.dataset.ef) return;
      if (e.key === "Enter") {
        e.preventDefault();
        saveTaskEdit();
      }
      if (e.key === "Escape") closeTaskEdit();
    };

    $("notes").oninput = function () {
      S.notes[Store.selectedDate] = this.value;
      Store.save();
    };
  }

  global.PlannerDaily = {
    render: render,
    initPlanner: initPlanner
  };
})(window);
