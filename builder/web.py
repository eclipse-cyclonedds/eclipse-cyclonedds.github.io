import re
from staticjinja import Site
from collections import defaultdict

from .database import VersionDatabase
from .paths import web_template_dir, pages_dir, content_dir
from .content import ContentProvider
from . import seo



def build_site(db: VersionDatabase, config: dict):
    linked_content_dir = web_template_dir / "content"
    try:
        linked_content_dir.symlink_to(content_dir)
    except FileExistsError:
        pass

    provider = ContentProvider()
    site = Site.make_site(
        searchpath=str(web_template_dir),
        outpath=str(pages_dir),
        env_globals={
            'releases': db.joined_release_streams(),
            'projects': db.projects,
            'config': config,
            'provider': provider
        },
        contexts=[(r".*", seo.page_context), (r".*\.md", provider.context)],
        mergecontexts=True,
        rules=[(r".*\.md", provider.render)],
    )
    site.render()

    seo.add_docs_canonicals()
    seo.write_sitemap(
        site.template_names,
        lastmod={content.path: content.meta['date'][0] for content in provider.content.values() if 'date' in content.meta},
    )
    seo.write_robots()
    linked_content_dir.unlink()
