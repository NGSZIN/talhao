# Talhão

Planner web estático (HTML, CSS e JavaScript puros). Os dados ficam no navegador de cada pessoa (localStorage); use **Exportar/Importar** para fazer backup.

## Como funciona a publicação

O workflow `.github/workflows/publicar.yml` roda a cada push na `main`, todo dia às 06:17 (horário de Cuiabá) e manualmente pela aba Actions. Ele executa `scripts/atualizar_noticias.py`, que grava as notícias do dia em `data/news.js`, e publica o site no GitHub Pages.

Para ativar: **Settings → Pages → Source: GitHub Actions**.
