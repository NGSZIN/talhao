"""Busca notícias no RSS do Google Notícias e grava data/news.js."""
import json
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

# Para mudar os assuntos, edite os textos de busca abaixo.
BUSCAS = {
    "news": "economia Brasil dólar inflação",
    "mt": '"Mato Grosso" -"Mato Grosso do Sul"',
    "agro": "agronegócio soja milho Mato Grosso",
}
QUANTIDADE = 4
FUSO = timezone(timedelta(hours=-4))  # Cuiabá


def ler_feed(xml):
    itens = []
    for item in ET.fromstring(xml).iter("item"):
        titulo = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        fonte = (item.findtext("source") or "").strip()
        try:
            quando = parsedate_to_datetime(item.findtext("pubDate"))
        except (TypeError, ValueError):
            continue
        if not titulo or not link.startswith("https://"):
            continue
        if fonte and titulo.endswith(" - " + fonte):
            titulo = titulo[: -len(" - " + fonte)]
        itens.append((quando, {
            "t": titulo,
            "src": fonte or "Google Notícias",
            "d": quando.astimezone(FUSO).date().isoformat(),
            "u": link,
        }))
    itens.sort(key=lambda par: par[0], reverse=True)
    return [noticia for _, noticia in itens[:QUANTIDADE]]


def baixar(busca):
    parametros = urllib.parse.urlencode(
        {"q": busca + " when:2d", "hl": "pt-BR", "gl": "BR", "ceid": "BR:pt-419"}
    )
    pedido = urllib.request.Request(
        "https://news.google.com/rss/search?" + parametros,
        headers={"User-Agent": "Mozilla/5.0"},
    )
    with urllib.request.urlopen(pedido, timeout=30) as resposta:
        return resposta.read()


def main():
    dados = {"date": datetime.now(FUSO).date().isoformat()}
    for chave, busca in BUSCAS.items():
        try:
            itens = ler_feed(baixar(busca))
            if not itens:
                raise ValueError("nenhuma notícia")
            dados[chave] = itens
            print(chave, len(itens), "notícias")
        except Exception as erro:
            print(f"::warning::Falha em {chave}: {erro}")
    if len(dados) == 1:
        sys.exit("Nenhuma busca funcionou.")
    destino = Path(__file__).resolve().parent.parent / "data" / "news.js"
    destino.write_text(
        "window.PLANNER_NEWS = " + json.dumps(dados, ensure_ascii=False, indent=2) + ";\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
