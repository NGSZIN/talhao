(function (global) {
  "use strict";

  var Store = global.PlannerStore;
  var Home = global.PlannerHome;
  var Daily = global.PlannerDaily;
  var Thoughts = global.PlannerThoughts;
  var Treino = global.PlannerTreino;
  var Financas = global.PlannerFinancas;
  var Welcome = global.PlannerWelcome;
  var $ = Store.$;

  /* Alternar tema claro/escuro */
  $("theme").onclick = function () {
    var r = document.documentElement;
    var dark = r.dataset.theme
      ? r.dataset.theme === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;
    r.dataset.theme = dark ? "light" : "dark";
    try {
      localStorage.setItem("planner-theme", r.dataset.theme);
    } catch (e) {}
  };

  /* Reaplica o tema escolhido da última vez */
  try {
    var savedTheme = localStorage.getItem("planner-theme");
    if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  } catch (e) {}

  /* Navegação entre abas */
  var VIEWS = ["inicio", "planner", "pensamentos", "treino", "financas", "tutor"];

  function view() {
    var h = location.hash.replace("#", "");
    if (VIEWS.indexOf(h) < 0) h = "inicio";
    VIEWS.forEach(function (v) {
      $("v-" + v).hidden = v !== h;
      $("t-" + v).className = v === h ? "on" : "";
    });
    if (h === "inicio" && Welcome) Welcome.renderBackupStatus();
  }

  VIEWS.forEach(function (v) {
    $("t-" + v).onclick = function () {
      location.hash = v;
      window.scrollTo(0, 0);
    };
  });
  window.addEventListener("hashchange", view);

  /* Inicialização dos módulos */
  Home.initDeadlines(Daily.render);
  Daily.initPlanner();
  Thoughts.initThoughts(Daily.render);
  Store.initBackup({
    onExport: function () {
      Welcome.renderBackupStatus();
    },
    onRestore: function () {
      Welcome.renderBackupStatus();
      Home.renderGreeting(true);
      Home.renderDeadlines();
      Daily.render();
      Thoughts.renderThoughts();
      Treino.reset();
      Financas.reset();
    }
  });

  view();
  Home.updateNotifBtn();
  Home.renderGreeting(false);
  Home.renderDeadlines();
  Home.triggerDeadlineNotification(false);
  Home.renderHome();
  Daily.render();
  Thoughts.renderThoughts();
  Treino.init();
  Financas.init();
  Welcome.init({
    onDone: function () {
      Home.renderGreeting(true);
    },
    onRush: function () {
      Daily.render();
    }
  });
})(window);
