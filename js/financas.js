(function (global) {
  "use strict";

  var Store = global.PlannerStore;
  var $ = Store.$;
  var S = Store.state;

  var CATS = {
    out: ["Alimentação", "Moradia", "Transporte", "Faculdade", "Contas", "Saúde", "Lazer", "Compras", "Outros"],
    in: ["Salário", "Bolsa / Estágio", "Freela", "Mesada", "Vendas", "Outros"]
  };

  var kind = "out";
  var editId = null; /* lançamento em edição */
  var now = new Date();
  var month = { y: now.getFullYear(), m: now.getMonth() }; /* mês exibido */

  function brl(cents) {
    return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  /* Aceita "12,50", "12.50", "1.234,56" e "R$ 30" */
  function parseValue(str) {
    var s = String(str).replace(/[R$\s]/g, "");
    if (!s) return NaN;
    if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
    return Math.round(parseFloat(s) * 100);
  }

  function monthKey() {
    return month.y + "-" + String(month.m + 1).padStart(2, "0");
  }

  function fillCats() {
    $("fn-cat").innerHTML = CATS[kind]
      .map(function (c) {
        return '<option value="' + c + '">' + c + "</option>";
      })
      .join("");
  }

  function setKind(k) {
    kind = k;
    Array.prototype.forEach.call(document.querySelectorAll("#fn-form .seg-b"), function (b) {
      b.classList.toggle("on", b.getAttribute("data-kind") === k);
    });
    $("fn-desc").placeholder = k === "out" ? "Descrição. Ex.: Mercado, Uber, Xerox…" : "Descrição. Ex.: Bolsa do estágio, Freela…";
    fillCats();
  }

  function showErr(msg) {
    var el = $("fn-err");
    el.textContent = msg;
    el.hidden = !msg;
  }

  function render() {
    var mk = monthKey();
    var items = S.finances.filter(function (f) {
      return f.date.slice(0, 7) === mk;
    });

    var label = new Date(month.y, month.m, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    $("fn-month-lbl").textContent = label.charAt(0).toUpperCase() + label.slice(1);

    var tin = 0;
    var tout = 0;
    items.forEach(function (f) {
      if (f.kind === "in") tin += f.cents;
      else tout += f.cents;
    });
    var saldo = tin - tout;
    $("fn-in").textContent = brl(tin);
    $("fn-out").textContent = brl(tout);
    $("fn-saldo").textContent = brl(saldo);
    $("fn-saldo").className = "fn-saldo" + (saldo < 0 ? " neg" : saldo > 0 ? " pos" : "");

    var pct = tin ? Math.round((tout / tin) * 100) : tout ? 100 : 0;
    var bar = $("fn-prog");
    bar.style.width = Math.min(100, pct) + "%";
    bar.className = pct > 100 ? "over" : pct >= 80 ? "warn" : "";
    $("fn-progtx").textContent = !items.length
      ? "Nenhum lançamento neste mês ainda."
      : tin
        ? "Você gastou " + pct + "% do que entrou" + (pct > 100 ? " · atenção, passou do que entrou" : "")
        : "Ainda sem entradas neste mês.";

    /* Gastos por categoria */
    var byCat = {};
    items.forEach(function (f) {
      if (f.kind === "out") byCat[f.cat] = (byCat[f.cat] || 0) + f.cents;
    });
    var cats = Object.keys(byCat).sort(function (a, b) {
      return byCat[b] - byCat[a];
    });
    if (!cats.length) {
      $("fn-cats").innerHTML = '<div class="empty">Os gastos do mês aparecem aqui, agrupados.</div>';
    } else {
      var max = byCat[cats[0]];
      $("fn-cats").innerHTML = cats
        .map(function (c) {
          var share = tout ? Math.round((byCat[c] / tout) * 100) : 0;
          return (
            '<div class="cat-row">' +
            '<div class="cat-top"><span>' + Store.esc(c) + "</span><b>" + brl(byCat[c]) + "</b></div>" +
            '<div class="cat-bar"><div style="width:' + Math.max(3, Math.round((byCat[c] / max) * 100)) + '%"></div></div>' +
            '<div class="cat-pct">' + share + "% dos gastos</div>" +
            "</div>"
          );
        })
        .join("");
    }

    /* Lista */
    var list = items.slice().sort(function (a, b) {
      return a.date < b.date ? 1 : a.date > b.date ? -1 : b.created - a.created;
    });
    if (!list.length) {
      $("fn-list").innerHTML = '<div class="empty">Sem lançamentos. Comece pelo próximo gasto do dia.</div>';
      return;
    }
    $("fn-list").innerHTML = list
      .map(function (f) {
        return (
          '<div class="t fn-item' + (f.id === editId ? " editing" : "") + '">' +
          '<div class="fn-info"><b>' + Store.esc(f.desc) + "</b>" +
          '<div class="tr-meta">' + Store.fd(f.date).slice(0, 5) + " · " + Store.esc(f.cat) + "</div></div>" +
          '<div class="fn-val ' + (f.kind === "in" ? "in" : "out") + '">' + (f.kind === "in" ? "+ " : "− ") + brl(f.cents) + "</div>" +
          '<button type="button" class="x" data-fn-edit="' + f.id + '" title="Editar lançamento" aria-label="Editar lançamento">✎</button>' +
          '<button type="button" class="x" data-fn-x="' + f.id + '" title="Excluir lançamento" aria-label="Excluir lançamento">×</button>' +
          "</div>"
        );
      })
      .join("");
  }

  function centsToText(c) {
    return (c / 100).toFixed(2).replace(".", ",");
  }

  function clearForm() {
    editId = null;
    $("fn-form").classList.remove("editing");
    $("fn-form-title").textContent = "Novo lançamento";
    $("fn-submit").textContent = "Salvar lançamento";
    $("fn-cancel").hidden = true;
    $("fn-desc").value = "";
    $("fn-val").value = "";
    showErr("");
  }

  function startEdit(f) {
    editId = f.id;
    setKind(f.kind);
    /* Categoria antiga que não está mais na lista continua disponível */
    if (CATS[f.kind].indexOf(f.cat) < 0) {
      var o = document.createElement("option");
      o.value = f.cat;
      o.textContent = f.cat;
      $("fn-cat").appendChild(o);
    }
    $("fn-cat").value = f.cat;
    $("fn-desc").value = f.desc;
    $("fn-val").value = centsToText(f.cents);
    $("fn-date").value = f.date;
    $("fn-form").classList.add("editing");
    $("fn-form-title").textContent = "Editar lançamento";
    $("fn-submit").textContent = "Salvar alterações";
    $("fn-cancel").hidden = false;
    showErr("");
    render();
    $("fn-form").closest(".card").scrollIntoView({ behavior: "smooth", block: "center" });
    $("fn-val").focus({ preventScroll: true });
  }

  function init() {
    $("fn-date").value = Store.todayS;
    setKind("out");

    $("fn-form").onclick = function (e) {
      var b = e.target.closest(".seg-b");
      if (b) setKind(b.getAttribute("data-kind"));
    };

    $("fn-form").onsubmit = function (e) {
      e.preventDefault();
      var desc = $("fn-desc").value.trim();
      var cents = parseValue($("fn-val").value);
      var date = $("fn-date").value;
      if (!desc) return showErr("Escreva uma descrição.");
      if (!(cents > 0)) return showErr("Valor inválido. Use, por exemplo, 25,90.");
      if (!date) return showErr("Escolha a data.");
      showErr("");
      var editing = editId && S.finances.find(function (x) {
        return x.id === editId;
      });
      if (editing) {
        editing.kind = kind;
        editing.desc = desc;
        editing.cents = cents;
        editing.cat = $("fn-cat").value;
        editing.date = date;
        Store.save();
        var ed = Store.parseDate(date);
        month = { y: ed.getFullYear(), m: ed.getMonth() };
        clearForm();
        render();
        return;
      }
      S.finances.push({
        id: Store.uid(),
        kind: kind,
        desc: desc,
        cents: cents,
        cat: $("fn-cat").value,
        date: date,
        created: Date.now()
      });
      Store.save();
      var d = Store.parseDate(date);
      month = { y: d.getFullYear(), m: d.getMonth() };
      $("fn-desc").value = "";
      $("fn-val").value = "";
      render();
    };

    $("fn-cancel").onclick = function () {
      clearForm();
      render();
    };
    $("fn-form").addEventListener("keydown", function (e) {
      if (e.key === "Escape" && editId) {
        clearForm();
        render();
      }
    });

    $("fn-list").onclick = function (e) {
      var edb = e.target.closest("[data-fn-edit]");
      if (edb) {
        var tf = S.finances.find(function (x) {
          return x.id === edb.getAttribute("data-fn-edit");
        });
        if (tf) startEdit(tf);
        return;
      }
      var b = e.target.closest("[data-fn-x]");
      if (!b) return;
      var id = b.getAttribute("data-fn-x");
      var f = S.finances.find(function (x) {
        return x.id === id;
      });
      if (!f || !confirm('Excluir o lançamento "' + f.desc + '" de ' + brl(f.cents) + "?")) return;
      S.finances = S.finances.filter(function (x) {
        return x.id !== id;
      });
      if (editId === id) clearForm();
      Store.save();
      render();
    };

    $("fn-prev").onclick = function () {
      month.m -= 1;
      if (month.m < 0) {
        month.m = 11;
        month.y -= 1;
      }
      render();
    };
    $("fn-next").onclick = function () {
      month.m += 1;
      if (month.m > 11) {
        month.m = 0;
        month.y += 1;
      }
      render();
    };

    render();
  }

  function reset() {
    clearForm();
    render();
  }

  global.PlannerFinancas = { init: init, render: render, reset: reset, parseValue: parseValue };
})(window);
