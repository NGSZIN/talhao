(function (global) {
  "use strict";

  var Store = global.PlannerStore;
  var $ = Store.$;
  var S = Store.state;

  var editingName = false;
  var openDlId = null;
  var editDraft = null; /* prazo em edição: { id, title, due, type } */

  /* Saudação por horário */
  function getGreeting() {
    var h = new Date().getHours();
    if (h >= 5 && h < 12) return "Bom dia";
    if (h >= 12 && h < 18) return "Boa tarde";
    return "Boa noite";
  }

  function renderGreeting(resetEdit) {
    if (resetEdit) editingName = false;
    var bar = $("greet-bar");
    var greet = getGreeting();
    var userName = Store.getUserName();
    bar.innerHTML = "";

    if (userName && !editingName) {
      var span = document.createElement("span");
      span.className = "greet-txt";
      span.textContent = greet + ", " + userName + "!";

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "edit-name";
      btn.title = "Alterar nome";
      btn.setAttribute("aria-label", "Alterar nome");
      btn.textContent = "✎";
      btn.onclick = function () {
        editingName = true;
        renderGreeting(false);
        var inp = $("uname-in");
        if (inp) {
          inp.focus();
          inp.select();
        }
      };

      bar.appendChild(span);
      bar.appendChild(btn);
    } else {
      var form = document.createElement("form");
      form.className = "name-form";

      var lbl = document.createElement("span");
      lbl.className = "greet-txt";
      lbl.textContent = greet + "!";

      var inp = document.createElement("input");
      inp.type = "text";
      inp.id = "uname-in";
      inp.placeholder = "Seu nome…";
      inp.maxLength = 40;
      inp.value = userName;
      inp.setAttribute("aria-label", "Seu nome");
      inp.onkeydown = function (e) {
        if (e.key === "Escape" && Store.getUserName()) {
          editingName = false;
          renderGreeting(false);
        }
      };

      var sub = document.createElement("button");
      sub.type = "submit";
      sub.className = "pri";
      sub.textContent = "Salvar";

      form.onsubmit = function (e) {
        e.preventDefault();
        Store.setUserName(inp.value);
        editingName = false;
        renderGreeting(false);
      };

      form.appendChild(lbl);
      form.appendChild(inp);
      form.appendChild(sub);
      bar.appendChild(form);
    }
  }

  setInterval(function () {
    if (!editingName) renderGreeting(false);
  }, 60000);

  /* Radar de prazos e roteiros anti-travamento */
  var ROTEIROS = {
    trabalho: [
      "Abrir o arquivo e montar só os tópicos/estrutura (10 min)",
      "Separar 3 referências ou fontes principais (15 min)",
      "Escrever o rascunho bruto sem se preocupar com perfeição (25 min)",
      "Revisar formatação, citações e entregar"
    ],
    prova: [
      "Listar os tópicos exatos que vão cair na prova (10 min)",
      "Fazer resumo ativo ou mapa mental do tópico mais difícil (20 min)",
      "Resolver 3 exercícios parecidos sem olhar a resposta (20 min)",
      "Revisão rápida dos pontos que geraram dúvida"
    ],
    lista: [
      "Ler toda a lista e marcar as questões mais fáceis (10 min)",
      "Resolver as 2 primeiras questões para pegar ritmo (20 min)",
      "Encarar as questões médias/difíceis com consulta ao material (25 min)",
      "Passar a limpo e conferir entrega"
    ],
    apresentacao: [
      "Definir os 4 ou 5 tópicos-chave da fala (10 min)",
      "Montar slides limpos com tópicos curtos (20 min)",
      "Treinar a explicação em voz alta cronometrando (15 min)",
      "Revisar arquivo e deixar pronto para projetar"
    ],
    projeto: [
      "Quebrar o projeto no menor entregável funcional possível (10 min)",
      "Configurar ambiente/estrutura inicial e testar (20 min)",
      "Implementar a parte principal sem distrações (25 min)",
      "Testar casos de erro e finalizar entrega"
    ],
    outro: [
      "Definir o primeiro passo mínimo de 15 minutos",
      "Executar o bloco principal sem abrir redes sociais",
      "Revisar e concluir a entrega"
    ]
  };

  var TYPE_LABEL = {
    trabalho: "Trabalho",
    prova: "Prova",
    lista: "Lista",
    apresentacao: "Apresentação",
    projeto: "Projeto",
    outro: "Atividade"
  };

  function updateNotifBtn() {
    var btn = $("notif-btn");
    if (!("Notification" in window)) {
      btn.hidden = true;
      return;
    }
    if (Notification.permission === "granted") {
      btn.textContent = "🔔 Alertas ativos";
      btn.title = "Clique para testar uma notificação agora";
    } else if (Notification.permission === "denied") {
      btn.textContent = "🔕 Notif. bloqueadas";
      btn.title = "Libere as notificações nas configurações do navegador";
    } else {
      btn.textContent = "🔔 Ativar alertas";
    }
  }

  function triggerDeadlineNotification(force) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    var urgent = S.deadlines.filter(function (d) {
      return !d.done && Store.diffDays(d.due) <= 2;
    });
    if (!urgent.length) {
      if (force) {
        new Notification("Talhão", { body: "Nenhum prazo vencendo nos próximos 2 dias!" });
      }
      return;
    }
    try {
      if (!force && localStorage.getItem(Store.KEYS.NOTIF) === Store.todayS) return;
      localStorage.setItem(Store.KEYS.NOTIF, Store.todayS);
    } catch (e) {}

    var lines = urgent.slice(0, 3).map(function (d) {
      var diff = Store.diffDays(d.due);
      var when = diff < 0 ? "atrasado" : diff === 0 ? "vence HOJE" : diff === 1 ? "vence amanhã" : "em 2 dias";
      return "• " + d.title + " (" + when + ")";
    });
    new Notification("Atenção aos prazos da faculdade!", { body: lines.join("\n") });
  }

  function editFormHtml() {
    var options = Object.keys(TYPE_LABEL)
      .map(function (k) {
        return (
          '<option value="' + k + '"' + (editDraft.type === k ? " selected" : "") + ">" + TYPE_LABEL[k] + "</option>"
        );
      })
      .join("");
    /* esc() não escapa aspas, necessárias dentro de value="" */
    var title = Store.esc(editDraft.title).replace(/"/g, "&quot;");

    return (
      '<form class="dl-item dl-form dl-edit">' +
      '<div class="dl-row"><input type="text" name="title" maxlength="100" required aria-label="Nome do prazo" value="' +
      title +
      '"></div>' +
      '<div class="dl-row">' +
      '<input type="date" name="due" required aria-label="Data de entrega" value="' +
      editDraft.due +
      '">' +
      '<select name="type" aria-label="Tipo de atividade">' +
      options +
      "</select>" +
      '<button type="submit" class="pri">Salvar</button>' +
      '<button type="button" class="sec" data-dl-cancel="1">Cancelar</button>' +
      "</div>" +
      "</form>"
    );
  }

  function closeEdit() {
    editDraft = null;
    renderDeadlines();
  }

  function renderDeadlines() {
    var list = $("dl-list");
    var alertBox = $("dl-alert");
    var badge = $("urg-cnt");

    var sorted = S.deadlines.slice().sort(function (a, b) {
      if (a.done !== b.done) return a.done - b.done;
      return a.due.localeCompare(b.due);
    });

    var urgentOpen = sorted.filter(function (d) {
      return !d.done && Store.diffDays(d.due) <= 2;
    });

    if (urgentOpen.length) {
      badge.hidden = false;
      badge.textContent = urgentOpen.length;
      alertBox.hidden = false;
      var names = urgentOpen.map(function (d) {
        var df = Store.diffDays(d.due);
        var tag = df < 0 ? "atrasado" : df === 0 ? "HOJE" : df === 1 ? "amanhã" : "em 2 dias";
        return d.title + " (" + tag + ")";
      });
      alertBox.textContent =
        "⚠️ Atenção: você tem " +
        urgentOpen.length +
        " prazo(s) próximo(s) — " +
        names.join(", ") +
        ". Abra o roteiro abaixo e faça só o 1º passo de 15 min!";
    } else {
      badge.hidden = true;
      alertBox.hidden = true;
    }

    if (!sorted.length) {
      list.innerHTML =
        '<div class="empty">Nenhum prazo cadastrado ainda. Clique em <b>+ Novo prazo</b> para organizar suas entregas da faculdade.</div>';
      return;
    }

    list.innerHTML = sorted
      .map(function (dl) {
        if (editDraft && editDraft.id === dl.id) return editFormHtml();

        var diff = Store.diffDays(dl.due);
        var pillCls = "p-neu";
        var pillTxt = "";

        if (dl.done) {
          pillCls = "p-ok";
          pillTxt = "Concluído ✓";
        } else if (diff < 0) {
          pillCls = "p-err";
          pillTxt = "Atrasado (" + Math.abs(diff) + "d)";
        } else if (diff === 0) {
          pillCls = "p-err";
          pillTxt = "Vence HOJE!";
        } else if (diff === 1) {
          pillCls = "p-wrn";
          pillTxt = "Vence AMANHÃ";
        } else if (diff <= 3) {
          pillCls = "p-wrn";
          pillTxt = "Faltam " + diff + " dias";
        } else {
          pillCls = "p-neu";
          pillTxt = "Faltam " + diff + " dias";
        }

        var sDone = dl.steps.filter(function (s) {
          return s.done;
        }).length;
        var isOpen = openDlId === dl.id;

        var stepsHtml = "";
        if (isOpen) {
          stepsHtml =
            '<div class="steps-box">' +
            '<div class="steps-tip">💡 <b>Como resolver sem travar:</b> foque em um bloco curto por vez ou envie o próximo passo para suas tarefas de hoje.</div>' +
            dl.steps
              .map(function (st) {
                return (
                  '<div class="step-row' +
                  (st.done ? " sdone" : "") +
                  '">' +
                  '<input type="checkbox" data-dl-step="' +
                  dl.id +
                  '" data-st="' +
                  st.id +
                  '"' +
                  (st.done ? " checked" : "") +
                  ">" +
                  "<span>" +
                  Store.esc(st.text) +
                  "</span>" +
                  (!st.done
                    ? '<button type="button" class="mini" data-to-today="' +
                      dl.id +
                      '" data-st="' +
                      st.id +
                      '" title="Adicionar às tarefas de hoje">+ Hoje</button>'
                    : "") +
                  "</div>"
                );
              })
              .join("") +
            '<div class="step-add">' +
            '<input type="text" placeholder="Adicionar outro micro-passo…" maxlength="100" data-new-step="' +
            dl.id +
            '">' +
            '<button type="button" class="mini" data-add-step="' +
            dl.id +
            '">Add</button>' +
            "</div>" +
            "</div>";
        }

        return (
          '<div class="dl-item' +
          (dl.done ? " done" : "") +
          '">' +
          '<div class="dl-top">' +
          '<input type="checkbox" data-dl-done="' +
          dl.id +
          '"' +
          (dl.done ? " checked" : "") +
          ' title="Marcar entrega como concluída">' +
          '<div class="dl-info">' +
          '<div class="dl-title">' +
          Store.esc(dl.title) +
          "</div>" +
          '<div class="dl-meta">' +
          '<span class="pill ' +
          pillCls +
          '">' +
          pillTxt +
          "</span>" +
          "<span>" +
          Store.fd(dl.due) +
          " · " +
          (TYPE_LABEL[dl.type] || "Atividade") +
          "</span>" +
          "<span>· " +
          sDone +
          "/" +
          dl.steps.length +
          " passos</span>" +
          "</div>" +
          "</div>" +
          '<div class="dl-actions">' +
          '<button type="button" class="mini" data-dl-open="' +
          dl.id +
          '">' +
          (isOpen ? "Ocultar passos" : "Como resolver ▾") +
          "</button>" +
          '<button type="button" class="x" data-dl-edit="' +
          dl.id +
          '" title="Editar prazo" aria-label="Editar prazo">✎</button>' +
          '<button type="button" class="x" data-dl-del="' +
          dl.id +
          '" aria-label="Excluir prazo">×</button>' +
          "</div>" +
          "</div>" +
          stepsHtml +
          "</div>"
        );
      })
      .join("");
  }

  function initDeadlines(onTaskAdded) {
    $("notif-btn").onclick = function () {
      if (!("Notification" in window)) return;
      if (Notification.permission === "granted") {
        triggerDeadlineNotification(true);
      } else if (Notification.permission !== "denied") {
        Notification.requestPermission().then(function (perm) {
          updateNotifBtn();
          if (perm === "granted") triggerDeadlineNotification(true);
        });
      } else {
        alert(
          "As notificações estão bloqueadas no navegador para esta página. Você ainda verá todos os alertas visuais aqui no Radar."
        );
      }
    };

    $("toggle-dl").onclick = function () {
      var f = $("dl-form");
      f.hidden = !f.hidden;
      if (!f.hidden) {
        if (!$("dl-date").value) {
          var d = new Date();
          d.setDate(d.getDate() + 3);
          $("dl-date").value = Store.iso(d);
        }
        $("dl-title").focus();
      }
    };

    $("dl-form").onsubmit = function (e) {
      e.preventDefault();
      var title = $("dl-title").value.trim();
      var due = $("dl-date").value;
      var type = $("dl-type").value;
      if (!title || !due) return;

      var steps = (ROTEIROS[type] || ROTEIROS.outro).map(function (txt) {
        return { id: Store.uid(), text: txt, done: false };
      });
      var id = Store.uid();
      S.deadlines.push({ id: id, title: title, due: due, type: type, done: false, steps: steps });
      Store.save();
      $("dl-title").value = "";
      $("dl-form").hidden = true;
      openDlId = id;
      renderDeadlines();
    };

    $("dl-list").onclick = function (e) {
      var t = e.target;
      if (t.dataset.dlDone) {
        var id = t.dataset.dlDone;
        S.deadlines.forEach(function (d) {
          if (d.id === id) d.done = t.checked;
        });
        Store.save();
        renderDeadlines();
        return;
      }
      if (t.dataset.dlOpen) {
        var oid = t.dataset.dlOpen;
        openDlId = openDlId === oid ? null : oid;
        renderDeadlines();
        return;
      }
      if (t.dataset.dlEdit) {
        var dlEdit = S.deadlines.find(function (d) {
          return d.id === t.dataset.dlEdit;
        });
        if (dlEdit) {
          editDraft = { id: dlEdit.id, title: dlEdit.title, due: dlEdit.due, type: dlEdit.type };
          renderDeadlines();
          $("dl-list").querySelector('.dl-edit input[name="title"]').focus();
        }
        return;
      }
      if (t.dataset.dlCancel) {
        closeEdit();
        return;
      }
      if (t.dataset.dlDel) {
        var did = t.dataset.dlDel;
        var doomed = S.deadlines.find(function (d) {
          return d.id === did;
        });
        if (!doomed || !confirm('Excluir o prazo "' + doomed.title + '" e os micro-passos dele?')) return;
        S.deadlines = S.deadlines.filter(function (d) {
          return d.id !== did;
        });
        Store.save();
        renderDeadlines();
        return;
      }
      if (t.dataset.dlStep) {
        var dlId = t.dataset.dlStep;
        var stId = t.dataset.st;
        S.deadlines.forEach(function (d) {
          if (d.id === dlId) {
            d.steps.forEach(function (s) {
              if (s.id === stId) s.done = t.checked;
            });
          }
        });
        Store.save();
        renderDeadlines();
        return;
      }
      if (t.dataset.toToday) {
        var dlObj = S.deadlines.find(function (d) {
          return d.id === t.dataset.toToday;
        });
        var stObj =
          dlObj &&
          dlObj.steps.find(function (s) {
            return s.id === t.dataset.st;
          });
        if (dlObj && stObj) {
          var newId = Store.uid();
          S.tasks.push({
            id: newId,
            date: Store.todayS,
            text: "[" + dlObj.title + "] " + stObj.text,
            done: false,
            prio: 2
          });
          if (!Store.focusTaskId) Store.focusTaskId = newId;
          Store.save();
          if (typeof onTaskAdded === "function") onTaskAdded();
          t.textContent = "✓ Enviado!";
          t.disabled = true;
        }
        return;
      }
      if (t.dataset.addStep) {
        var aid = t.dataset.addStep;
        var inp = $("dl-list").querySelector('input[data-new-step="' + aid + '"]');
        var val = inp && inp.value.trim();
        if (val) {
          S.deadlines.forEach(function (d) {
            if (d.id === aid) d.steps.push({ id: Store.uid(), text: val, done: false });
          });
          Store.save();
          renderDeadlines();
        }
      }
    };

    /* Guarda o que foi digitado, caso a lista seja redesenhada durante a edição */
    $("dl-list").oninput = function (e) {
      if (editDraft && e.target.closest(".dl-edit")) editDraft[e.target.name] = e.target.value;
    };

    $("dl-list").onsubmit = function (e) {
      e.preventDefault();
      if (!editDraft) return;
      var f = e.target.elements;
      var title = f.namedItem("title").value.trim();
      var due = f.namedItem("due").value;
      if (!title || !due) return;
      S.deadlines.forEach(function (d) {
        if (d.id === editDraft.id) {
          d.title = title;
          d.due = due;
          d.type = f.namedItem("type").value;
        }
      });
      Store.save();
      closeEdit();
    };

    $("dl-list").onkeydown = function (e) {
      if (e.key === "Escape" && editDraft) {
        closeEdit();
        return;
      }
      if (e.key === "Enter" && e.target.dataset.newStep) {
        e.preventDefault();
        var aid = e.target.dataset.newStep;
        var val = e.target.value.trim();
        if (val) {
          S.deadlines.forEach(function (d) {
            if (d.id === aid) d.steps.push({ id: Store.uid(), text: val, done: false });
          });
          Store.save();
          renderDeadlines();
        }
      }
    };
  }

  /* Cotação USD e Notícias */
  var HOME = {
    date: "2026-11-30",
    usd: { v: 5.54, prev: 5.5156, note: "Cotação de referência (30/11)" },
    news: [
      {
        t: "Escolha de Trabuco para a Fazenda anima o mercado",
        s: "Dólar caiu cerca de 4% na sexta (27) e acumulou queda perto de 7% na semana.",
        src: "Money Times",
        u: "https://www.moneytimes.com.br/mercado-segue-de-olho-em-anuncios-do-governo-enquanto-exterior-se-recupera-ibovespa-em-dolar-cai-nesta-segunda-feira-30-rens/"
      },
      {
        t: "Ibovespa abre novembro em alta acima de 177 mil pontos",
        s: "No último pregão do mês, a bolsa sobe com o pacote fiscal no radar.",
        src: "Portal do Agronegócio",
        u: "https://www.portaldoagronegocio.com.br/economia/mercado-financeiro/noticias/ibovespa-hoje-supera-177-mil-pontos-dolar-sobe-a-r-5-54-e-bolsas-globais-avancam"
      },
      {
        t: "Boletim Focus eleva projeção de inflação",
        s: "Analistas aumentaram a estimativa para 2026 e 2027 e mantiveram a da Selic.",
        src: "Metrópoles",
        u: "https://www.metropoles.com/brasil/ibovespa-hoje-30-11"
      },
      {
        t: "Semana tem PIB do 3º trimestre e emprego nos EUA",
        s: "O IBGE divulga o PIB na quarta; o relatório de emprego americano sai na sexta.",
        src: "CNN Brasil",
        u: "https://www.cnnbrasil.com.br/economia/money/mercado/mercado-financeiro-ibovespa-dolar-30-novembro-2026/"
      }
    ],
    mt: [
      {
        t: "Mato Grosso confirma primeiro caso de Mpox em 2026",
        s: "A secretaria estadual de Saúde informou que o paciente mora em Rondonópolis.",
        src: "Só Notícias",
        d: "2026-11-26",
        u: "https://www.sonoticias.com.br/saude/mato-grosso-confirma-primeiro-caso-de-mpox-em-2026/"
      },
      {
        t: "MT tem a 3ª menor taxa de desocupação do país",
        s: "O estado registrou 2,6% entre julho e setembro deste ano.",
        src: "Só Notícias",
        d: "2026-11-18",
        u: "https://www.sonoticias.com.br/economia/mato-grosso-tem-3a-menor-taxa-de-desocupacao-do-pais-no-terceiro-trimestre/"
      },
      {
        t: "Período proibitivo do fogo em MT vai até 30 de novembro",
        s: "A regra vale para Amazônia, Cerrado e Pantanal e busca reduzir incêndios na estiagem.",
        src: "Só Notícias",
        d: "2026-07-01",
        u: "https://www.sonoticias.com.br/geral/periodo-proibitivo-para-uso-do-fogo-comeca-hoje-em-mato-grosso-veja-as-regras/"
      }
    ],
    agro: [
      {
        t: "Semeadura da soja em MT chega a 98,3%",
        s: "Está acima da média das cinco últimas safras; o Imea projeta 48,88 milhões de toneladas.",
        src: "Revista Cultivar",
        d: "2026-11-13",
        u: "https://www.revistacultivar.com.br/noticias/mt-safra-2026-27-semeadura-de-soja-atinge-98-3"
      },
      {
        t: "Plantio de soja no Brasil chega a 66,8% da área",
        s: "Dado da Conab até 6 de novembro; uma semana antes era 54,3%.",
        src: "Compre Rural",
        d: "2026-11-06",
        u: "https://comprerural.com/plantio-soja-safra-2026-27-conab-mato-grosso/"
      },
      {
        t: "Imea estima 53,68 milhões de t de milho segunda safra em MT",
        s: "A área deve crescer, mas a produtividade esperada é menor.",
        src: "Revista Cultivar",
        d: "2026-11-13",
        u: "https://www.revistacultivar.com.br/noticias/mt-safra-2026-27-semeadura-de-soja-atinge-98-3"
      }
    ]
  };

  /* Notícias do dia (data/news.js) substituem as fixas acima, quando existirem */
  var daily = global.PLANNER_NEWS;
  var newsDate = HOME.date;
  if (daily && daily.date) {
    ["news", "mt", "agro"].forEach(function (k) {
      if (Array.isArray(daily[k]) && daily[k].length) {
        HOME[k] = daily[k];
        newsDate = daily.date;
      } else {
        HOME[k].forEach(function (x) {
          x.d = x.d || HOME.date;
        });
      }
    });
  }

  function renderUsdDisplay(val, pct, subtitle) {
    $("usdv").textContent = "R$ " + val.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    var varTxt = (pct >= 0 ? "+" : "") + pct.toFixed(2).replace(".", ",") + "%";
    $("usdn").textContent = subtitle + " · " + varTxt;
  }

  function fetchUsd(manual) {
    var btn = $("usd-ref");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Atualizando…";
    }
    fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL")
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        var d = data && data.USDBRL;
        if (!d || !d.bid) throw new Error("Resposta inválida");
        var val = parseFloat(d.bid);
        var pct = parseFloat(d.pctChange) || 0;
        var now = new Date();
        var hhmm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
        var sub = "AwesomeAPI · hoje às " + hhmm;
        renderUsdDisplay(val, pct, sub);
        try {
          localStorage.setItem(Store.KEYS.USD, JSON.stringify({ val: val, pct: pct, sub: sub }));
        } catch (e) {}
      })
      .catch(function () {
        if (manual) $("usdn").textContent += " (offline)";
      })
      .finally(function () {
        if (btn) {
          btn.disabled = false;
          btn.textContent = "↻ Atualizar";
        }
      });
  }

  function renderHome() {
    var cached = null;
    try {
      var c = localStorage.getItem(Store.KEYS.USD);
      if (c) cached = JSON.parse(c);
    } catch (e) {}

    if (cached && typeof cached.val === "number") {
      renderUsdDisplay(cached.val, cached.pct || 0, cached.sub || "Última cotação salva");
    } else {
      var u = HOME.usd;
      var pc = (u.v / u.prev - 1) * 100;
      renderUsdDisplay(u.v, pc, u.note);
    }
    fetchUsd(false);

    var st = $("stale");
    if (newsDate !== Store.todayS) {
      st.hidden = false;
      st.textContent =
        "As notícias abaixo foram atualizadas em " +
        Store.fd(newsDate) +
        ". A cotação do dólar acima é atualizada automaticamente quando há conexão.";
    }

    [
      ["n-eco", HOME.news],
      ["n-mt", HOME.mt],
      ["n-agro", HOME.agro]
    ].forEach(function (g) {
      var container = $(g[0]);
      container.innerHTML = "";
      g[1].forEach(function (x) {
        var div = document.createElement("div");
        div.className = "nw";
        var a = document.createElement("a");
        a.href = x.u;
        a.target = "_blank";
        a.rel = "noopener";
        var b = document.createElement("b");
        b.textContent = x.t;
        a.appendChild(b);

        var p = document.createElement("p");
        p.textContent = x.s;
        var sm = document.createElement("small");
        sm.textContent = x.src + " · " + Store.fd(x.d || HOME.date);

        div.appendChild(a);
        if (x.s) div.appendChild(p);
        div.appendChild(sm);
        container.appendChild(div);
      });
    });

    $("usd-ref").onclick = function () {
      fetchUsd(true);
    };
  }

  global.PlannerHome = {
    renderGreeting: renderGreeting,
    updateNotifBtn: updateNotifBtn,
    triggerDeadlineNotification: triggerDeadlineNotification,
    renderDeadlines: renderDeadlines,
    initDeadlines: initDeadlines,
    renderHome: renderHome
  };
})(window);
