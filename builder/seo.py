"""Search engine optimisation helpers: page paths, sitemap.xml, robots.txt and canonical links for the docs.

Everything written here must be deterministic (no timestamps), because the nightly build only commits
when something in pages/ changed.
"""
import re
from pathlib import Path
from typing import Dict, Iterable, List, Optional
from xml.sax.saxutils import escape

import jinja2

from .paths import pages_dir, docs_dir


SITE_URL = "https://cyclonedds.io"

# Sphinx output that should not be listed in the sitemap.
_DOCS_EXCLUDED_DIRS = {"_static", "_sources", "_images", "_modules", "_downloads"}
_DOCS_EXCLUDED_FILES = {"genindex.html", "search.html", "py-modindex.html"}

_CANONICAL_RE = re.compile(r'<link rel="canonical"[^>]*>')
_HEAD_END = "</head>"


def page_path(template_name: str) -> str:
    """The URL path a web template is served at, e.g. 'content/faq.md' -> '/content/faq.html'."""
    path = Path(template_name)
    if path.suffix == ".md":
        path = path.with_suffix(".html")
    url = "/" + path.as_posix()
    if url.endswith("/index.html"):
        url = url[: -len("index.html")]
    return url


def page_context(template: jinja2.Template) -> Dict[str, str]:
    return {"page_path": page_path(template.name)}


def _is_web_page(template_name: str) -> bool:
    return not any(part.startswith("_") for part in Path(template_name).parts) and template_name.endswith((".html", ".md"))


def _latest_docs_pages() -> List[str]:
    paths = []
    for project_dir in sorted(p for p in docs_dir.iterdir() if p.is_dir()):
        latest = project_dir / "latest"
        if not latest.is_dir():
            continue
        for html in sorted(latest.rglob("*.html")):
            rel = html.relative_to(latest)
            if rel.parts[0] in _DOCS_EXCLUDED_DIRS or rel.name in _DOCS_EXCLUDED_FILES or rel.name.endswith(".part.html"):
                continue
            paths.append(page_path(html.relative_to(pages_dir).as_posix()))
    return paths


def write_sitemap(template_names: Iterable[str], lastmod: Optional[Dict[str, str]] = None) -> None:
    """Write pages/sitemap.xml with all web pages and the latest version of every project's docs.

    Older documentation versions are left out on purpose: they point to 'latest' via rel=canonical.
    """
    lastmod = lastmod or {}
    urls = sorted({page_path(name) for name in template_names if _is_web_page(name)})
    urls += _latest_docs_pages()

    lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for url in urls:
        lines.append("  <url>")
        lines.append(f"    <loc>{escape(SITE_URL + url)}</loc>")
        if url in lastmod:
            lines.append(f"    <lastmod>{escape(lastmod[url])}</lastmod>")
        lines.append("  </url>")
    lines.append("</urlset>")
    _write_if_changed(pages_dir / "sitemap.xml", "\n".join(lines) + "\n")


def write_robots() -> None:
    _write_if_changed(
        pages_dir / "robots.txt",
        "User-agent: *\n"
        "Allow: /\n"
        "Disallow: /docs/*/_sources/\n"
        "Disallow: /docs/*/*/_sources/\n"
        "\n"
        f"Sitemap: {SITE_URL}/sitemap.xml\n",
    )


def add_docs_canonicals() -> None:
    """Point every docs page at its 'latest' counterpart with rel=canonical.

    Pages under latest/ get a self-referencing canonical. Pages of older versions point to the same page in
    latest/ if it exists there; otherwise they keep a self-referencing canonical. The change is idempotent.
    """
    if not docs_dir.is_dir():
        return
    for project_dir in sorted(p for p in docs_dir.iterdir() if p.is_dir()):
        latest = project_dir / "latest"
        for version_dir in sorted(p for p in project_dir.iterdir() if p.is_dir()):
            for html in version_dir.rglob("*.html"):
                rel = html.relative_to(version_dir)
                if rel.parts[0] in _DOCS_EXCLUDED_DIRS:
                    continue
                target = latest / rel if (latest / rel).exists() else html
                url = SITE_URL + "/" + target.relative_to(pages_dir).as_posix()
                if url.endswith("/index.html"):
                    url = url[: -len("index.html")]
                _set_canonical(html, url)


def _set_canonical(html: Path, url: str) -> None:
    try:
        text = html.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        return
    if _HEAD_END not in text:
        return
    tag = f'<link rel="canonical" href="{escape(url)}" />'
    new = _CANONICAL_RE.sub("", text, count=1)
    new = new.replace(_HEAD_END, tag + _HEAD_END, 1)
    if new != text:
        html.write_text(new, encoding="utf-8")


def _write_if_changed(path: Path, content: str) -> None:
    if path.exists() and path.read_text(encoding="utf-8") == content:
        return
    path.write_text(content, encoding="utf-8")
