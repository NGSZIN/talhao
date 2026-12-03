(function (global) {
  "use strict";

  var Store = global.PlannerStore;
  var $ = Store.$;
  var S = Store.state;

  var thFilter = "all";

  function addThought() {
    var txt = $("th-text").value.trim();
    if (!txt) return;
    var tag = $("th-tag").value;
    var now = new Date();
    var stamp =
      Store.fd(Store.iso(now)) +
      " às " +
      String(now.getHours()).padStart(2, "0") +
      ":" +
      String(now.getMinutes()).padStart(2, "0");

    S.thoughts.unshift({
      id: Store.uid(),
      text: txt,
      tag: tag,
      createdAt: stamp,
      star: false
    });
    $("th-text").value = "";
    Store.save();
    renderThoughts();
  }

  function renderThoughts() {
    var q = ($("th-search").value || "").trim().toLowerCase();
    var items = S.thoughts.filter(function (item) {
      if (thFilter === "star" && !item.star) return false;
      if (thFilter !== "all" && thFilter !== "star" && item.tag !== thFilter) return false;
      if (q && item.text.toLowerCase().indexOf(q) === -1 && item.tag.toLowerCase().indexOf(q) === -1) {
        return false;
      }
      return true;
    });

    $("th-count").textContent = S.thoughts.length;
    var box = $("th-list");
    if (!items.length) {
      box.innerHTML =
        '<div class="empty">' +
        (S.thoughts.length
          ? "Nenhum pensamento encontrado com esse filtro."
          : "Nenhum pensamento anotado ainda. Use o campo acima sempre que surgir uma ideia!") +
        "</div>";
      return;
    }

    box.innerHTML = items
      .map(function (item) {
        return (
          '<div class="th-item">' +
          '<div class="th-head">' +
          '<span class="pill p-neu">' +
          Store.esc(item.tag) +
          "</span>" +
          "<small>" +
          Store.esc(item.createdAt || "") +
          "</small>" +
          "</div>" +
          '<div class="th-body">' +
          Store.esc(item.text) +
          "</div>" +
          '<div class="th-foot">' +
          '<button type="button" class="star' +
          (item.star ? " on" : "") +
          '" data-th-star="' +
          item.id +
          '" title="Destacar ideia">' +
          (item.star ? "★" : "☆") +
          "</button>" +
          '<button type="button" class="mini" data-th-task="' +
          item.id +
          '">→ Tarefa hoje</button>' +
          '<button type="button" class="x" data-th-del="' +
          item.id +
          '" aria-label="Excluir pensamento" style="margin-left:auto">×</button>' +
          "</div>" +
          "</div>"
        );
      })
      .join("");
  }

  function initThoughts(onTaskAdded) {
    $("th-add").onclick = addThought;
    $("th-text").onkeydown = function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        addThought();
      }
    };
    $("th-search").oninput = renderThoughts;
    $("th-filters").onclick = function (e) {
      var btn = e.target.closest("[data-f]");
      if (!btn) return;
      thFilter = btn.dataset.f;
      $("th-filters")
        .querySelectorAll(".chip")
        .forEach(function (c) {
          c.classList.toggle("on", c.dataset.f === thFilter);
        });
      renderThoughts();
    };

    $("th-list").onclick = function (e) {
      var t = e.target;
      if (t.dataset.thStar) {
        var id = t.dataset.thStar;
        S.thoughts.forEach(function (x) {
          if (x.id === id) x.star = !x.star;
        });
        Store.save();
        renderThoughts();
        return;
      }
      if (t.dataset.thTask) {
        var item = S.thoughts.find(function (x) {
          return x.id === t.dataset.thTask;
        });
        if (item) {
          var summary = item.text.length > 110 ? item.text.slice(0, 107) + "…" : item.text;
          S.tasks.push({
            id: Store.uid(),
            date: Store.todayS,
            text: summary,
            done: false,
            prio: 1
          });
          Store.save();
          if (typeof onTaskAdded === "function") onTaskAdded();
          t.textContent = "✓ Enviado p/ hoje!";
          t.disabled = true;
        }
        return;
      }
      if (t.dataset.thDel) {
        var did = t.dataset.thDel;
        if (!confirm("Excluir este pensamento?")) return;
        S.thoughts = S.thoughts.filter(function (x) {
          return x.id !== did;
        });
        Store.save();
        renderThoughts();
      }
    };
  }

  global.PlannerThoughts = {
    renderThoughts: renderThoughts,
    initThoughts: initThoughts
  };
})(window);
