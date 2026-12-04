/* Tutor do Resumão: chat com o agente de dúvidas (exclusivo para compradores). */
(function (global) {
  "use strict";

  /* Endereço do servidor (Cloudflare Worker). Vazio = aba mostra "em breve". */
  var AGENTE_URL = "";

  var K_SESSAO = "talhao-tutor-sessao";
  var K_CONVERSA = "talhao-tutor-conversa";
  var MAX_GUARDADAS = 40; /* mensagens guardadas no aparelho */
  var MAX_ENVIADAS = 12; /* histórico mandado a cada pergunta */

  var SUGESTOES = [
    "Qual a diferença entre praga quarentenária A1 e A2?",
    "Me faça 3 questões Certo/Errado sobre o SUASA",
    "Quais as pegadinhas mais comuns sobre a Lei 9.712/1998?"
  ];

  function $(id) {
    return document.getElementById(id);
  }

  function ler(chave, padrao) {
    try {
      var v = JSON.parse(localStorage.getItem(chave));
      return v == null ? padrao : v;
    } catch (e) {
      return padrao;
    }
  }

  function gravar(chave, valor) {
    try {
      if (valor == null) localStorage.removeItem(chave);
      else localStorage.setItem(chave, JSON.stringify(valor));
    } catch (e) {}
  }

  var sessao = ler(K_SESSAO, null); /* { token, email } */
  var conversa = ler(K_CONVERSA, []); /* [{ role, content }] */
  var ocupado = false;

  /* Markdown simples e seguro: escapa tudo e depois aplica negrito, itálico, código, listas e títulos. */
  function esc(t) {
    return t.replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function inline(t) {
    return t
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<i>$2</i>");
  }

  function md(texto) {
    var linhas = esc(texto).split("\n");
    var html = "";
    var lista = null;
    function fecha() {
      if (lista) html += "</" + lista + ">";
      lista = null;
    }
    linhas.forEach(function (l) {
      var m;
      if ((m = l.match(/^\s*[-*•]\s+(.*)/))) {
        if (lista !== "ul") {
          fecha();
          html += "<ul>";
          lista = "ul";
        }
        html += "<li>" + inline(m[1]) + "</li>";
      } else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) {
        if (lista !== "ol") {
          fecha();
          html += "<ol>";
          lista = "ol";
        }
        html += "<li>" + inline(m[1]) + "</li>";
      } else if ((m = l.match(/^#{1,4}\s+(.*)/))) {
        fecha();
        html += "<p><b>" + inline(m[1]) + "</b></p>";
      } else if (l.trim() === "") {
        fecha();
      } else {
        fecha();
        html += "<p>" + inline(l) + "</p>";
      }
    });
    fecha();
    return html;
  }

  function bolha(m) {
    var d = document.createElement("div");
    d.className = "tu-bolha " + (m.role === "user" ? "tu-eu" : "tu-ia");
    if (m.role === "user") d.textContent = m.content;
    else d.innerHTML = m.content ? md(m.content) : '<span class="tu-pensando">Pensando<i>.</i><i>.</i><i>.</i></span>';
    return d;
  }

  function renderLista() {
    var lista = $("tu-lista");
    lista.innerHTML = "";
    if (!conversa.length) {
      var v = document.createElement("div");
      v.className = "tu-vazio sub";
      v.textContent = "Olá! Pergunte qualquer dúvida da matéria. Eu respondo com base no Resumão e digo de qual norma tirei.";
      lista.appendChild(v);
    }
    conversa.forEach(function (m) {
      lista.appendChild(bolha(m));
    });
    var sug = $("tu-sugestoes");
    sug.innerHTML = "";
    if (!conversa.length) {
      SUGESTOES.forEach(function (s) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "mini";
        b.textContent = s;
        b.onclick = function () {
          enviar(s);
        };
        sug.appendChild(b);
      });
    }
  }

  function rolar() {
    var lista = $("tu-lista");
    lista.scrollTop = lista.scrollHeight;
  }

  function mostrar() {
    $("tu-off").hidden = !!AGENTE_URL;
    $("tu-login").hidden = !AGENTE_URL || !!sessao;
    $("tu-chat").hidden = !AGENTE_URL || !sessao;
    if (AGENTE_URL && sessao) {
      renderLista();
      rolar();
    }
  }

  function sair() {
    sessao = null;
    gravar(K_SESSAO, null);
    mostrar();
  }

  function entrar(ev) {
    ev.preventDefault();
    var email = $("tu-email").value.trim();
    var erro = $("tu-login-erro");
    erro.hidden = true;
    $("tu-entrar").disabled = true;
    fetch(AGENTE_URL + "/entrar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email })
    })
      .then(function (r) {
        return r.json();
      })
      .then(function (d) {
        if (d.token) {
          sessao = { token: d.token, email: d.email };
          gravar(K_SESSAO, sessao);
          mostrar();
        } else {
          erro.textContent = d.erro || "Não foi possível entrar.";
          erro.hidden = false;
        }
      })
      .catch(function () {
        erro.textContent = "Sem conexão com o tutor. Confira sua internet e tente de novo.";
        erro.hidden = false;
      })
      .then(function () {
        $("tu-entrar").disabled = false;
      });
  }

  function enviar(texto) {
    texto = (texto || "").trim();
    if (!texto || ocupado) return;
    ocupado = true;
    $("tu-enviar").disabled = true;
    $("tu-texto").value = "";

    conversa.push({ role: "user", content: texto.slice(0, 2000) });
    var resposta = { role: "assistant", content: "" };
    conversa.push(resposta);
    renderLista();
    rolar();
    var alvo = $("tu-lista").lastChild;

    /* Só pares completos vão como histórico (a última resposta ainda está vazia). */
    var historico = conversa.slice(0, -1).filter(function (m) {
      return m.content && !m.erro;
    }).map(function (m) {
      return { role: m.role, content: m.content };
    }).slice(-MAX_ENVIADAS);
    var pergunta = conversa[conversa.length - 2];

    function termina(erroTexto) {
      if (erroTexto) resposta.content = (resposta.content ? resposta.content + "\n\n" : "") + "⚠️ " + erroTexto;
      if (!resposta.content) resposta.content = "⚠️ Não veio resposta. Tente de novo.";
      alvo.innerHTML = md(resposta.content);
      conversa = conversa.slice(-MAX_GUARDADAS);
      gravar(K_CONVERSA, conversa);
      ocupado = false;
      $("tu-enviar").disabled = false;
      rolar();
    }

    fetch(AGENTE_URL + "/perguntar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: sessao.token, mensagens: historico })
    })
      .then(function (r) {
        if (!r.ok) {
          return r.json().then(function (d) {
            /* Pergunta não respondida fica na tela, mas não entra no histórico. */
            pergunta.erro = resposta.erro = true;
            termina(d.erro || "Erro ao perguntar.");
            if (d.sair) sair();
          });
        }
        var leitor = r.body.getReader();
        var dec = new TextDecoder();
        function passo() {
          return leitor.read().then(function (p) {
            if (p.done) return termina();
            resposta.content += dec.decode(p.value, { stream: true });
            alvo.innerHTML = md(resposta.content);
            rolar();
            return passo();
          });
        }
        return passo();
      })
      .catch(function () {
        if (!resposta.content) pergunta.erro = resposta.erro = true;
        termina("Sem conexão com o tutor. Confira sua internet e tente de novo.");
      });
  }

  function init() {
    $("tu-login-form").onsubmit = entrar;
    $("tu-sair").onclick = sair;
    $("tu-nova").onclick = function () {
      if (ocupado) return;
      conversa = [];
      gravar(K_CONVERSA, conversa);
      renderLista();
    };
    $("tu-form").onsubmit = function (ev) {
      ev.preventDefault();
      enviar($("tu-texto").value);
    };
    $("tu-texto").addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" && !ev.shiftKey && !("ontouchstart" in window)) {
        ev.preventDefault();
        enviar($("tu-texto").value);
      }
    });
    mostrar();
  }

  init();
  global.PlannerTutor = { render: mostrar };
})(window);
