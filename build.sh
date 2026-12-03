#!/bin/sh
# Inlines the modules into one self-contained page.
#   dist/artifact.html  — for publishing (no doctype/head/body; the host wraps it)
#   dist/local.html     — the same page wrapped for opening straight off disk
#   dist/standalone/index.html — deployable: three.js inlined
#   docs/index.html            — the same file, served by GitHub Pages
set -e
cd "$(dirname "$0")"
mkdir -p dist
python3 - <<'PY'
import io, os
order = ['ads.js', 'physics.js', 'world.js', 'hud.js', 'skins.js', 'rooms.js', 'game.js']
missing = [f for f in order if not os.path.exists(f)]
if missing:
    raise SystemExit('missing module(s): ' + ', '.join(missing))
mods = []
for f in order:
    src = io.open(f, encoding='utf-8').read()
    mods.append('/* ==== %s ==== */\n%s' % (f, src))
blob = '\n'.join(mods)
shell = io.open('shell.html', encoding='utf-8').read()
art = shell.replace('__MODULES__', blob)
io.open('dist/artifact.html', 'w', encoding='utf-8').write(art)
# Mirror the reset the artifact host injects, so local.html behaves like the
# published page rather than subtly differently.
HEAD_RESET = ('<style>:root{color-scheme:light}body{margin:0;'
              'font:14px system-ui,sans-serif;background:#faf9f7}'
              'img{max-width:100%}[hidden]{display:none!important}</style>')
local = ('<!doctype html><html lang="en"><head><meta charset="utf-8">'
         '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
         + HEAD_RESET + '</head><body>' + art + '</body></html>')
io.open('dist/local.html', 'w', encoding='utf-8').write(local)

# ---- dist/standalone/index.html : the deployable build -----------------------
# Three.js is inlined, so the only remaining network request is the Google
# Fonts stylesheet (the HUD declares real fallback stacks, so it degrades).
# Runs from any static host, an itch.io zip, file://, or a USB stick.
THREE_SRC = 'test/vendor/three.min.js'
if os.path.exists(THREE_SRC):
    three = io.open(THREE_SRC, encoding='utf-8').read()
    body = art.replace(
        '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>',
        '<script>/* three.js r128 (MIT) */\n' + three + '\n</script>')
    if 'cdnjs' in body:
        raise SystemExit('standalone build still references a CDN')
    desc = (u'Free 3D browser game of the Lebanese saying \u0628\u0644\u0651\u0637 '
            u'\u0627\u0644\u0628\u062d\u0631, "go tile the sea". Lay tiles over the '
            u'Mediterranean off the Saida corniche while the waves take them back.')
    # where the game lives: link previews need absolute URLs. Change here for a new domain.
    site = 'https://balletlba7er.com/'
    og_title = u'Ballet l Ba7er — بلّط البحر'
    # the browser-tab and search-result title: name, Arabic name, and what it is
    page_title = u'Ballet l Ba7er (بلّط البحر) — Tile the Sea, a Free 3D Browser Game'
    # search engines and AI assistants: structured data, plus the crawlable
    # files (about page, robots.txt, sitemap.xml, llms.txt) in seo/
    jsonld = io.open('seo/game.jsonld', encoding='utf-8').read().strip()
    if '</' in jsonld:
        raise SystemExit('seo/game.jsonld must not contain "</"')
    # the canvas has no words a crawler can read: the shell's title goes, the
    # real one is set in <head>, and a plain summary with a link to the about
    # page sits in the page for anyone (or anything) that cannot run the game
    body = body.replace('<title>Ballet l Ba7er</title>', '', 1)
    body = body.replace(
        '<div id="fatal" hidden>',
        '<noscript><div style="position:fixed;inset:0;z-index:95;display:grid;place-content:center;'
        'gap:10px;padding:24px;background:#0b3a4f;color:#edf6f3;text-align:center">'
        u'<h1 style="margin:0;color:#f2b733">Ballet l Ba7er — بلّط البحر</h1>'
        '<p style="max-width:42ch;margin:0 auto;font-size:17px;line-height:1.5">A free 3D browser game '
        u'of the Lebanese saying "go tile the sea": lay tiles out over the Mediterranean off the '
        'Saida corniche while the waves take them back. It needs JavaScript and WebGL to run.</p>'
        '<p><a href="about/" style="color:#f2b733">About the game, the saying and how to play</a></p>'
        '</div></noscript>\n<div id="fatal" hidden>', 1)
    body = body.replace(
        'or switch hardware acceleration back on.</p>',
        'or switch hardware acceleration back on.</p>\n  <p><a href="about/" style="color:#f2b733">'
        'About the game and how to play</a></p>', 1)
    # Umami visitor stats (no cookies). Paste the website ID from the Umami
    # dashboard; empty means no tracking script is added. data-domains keeps
    # localhost and file:// test runs out of the numbers.
    UMAMI_ID = 'cced7f31-6f7d-4f6a-a614-279b909d1dc3'
    UMAMI_SRC = 'https://cloud.umami.is/script.js'
    umami = ''
    if UMAMI_ID:
        umami = ('<script defer src="' + UMAMI_SRC + '" data-website-id="' + UMAMI_ID
                 + '" data-domains="' + site.split('//', 1)[1].strip('/') + '"></script>')
    head = (
        '<meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
        '<title>' + page_title + '</title>'
        '<meta name="description" content="' + desc.replace('"', '&quot;') + '">'
        '<meta name="robots" content="index,follow,max-image-preview:large">'
        '<meta name="author" content="Karim Merhi">'
        '<meta name="theme-color" content="#0b3a4f">'
        '<link rel="canonical" href="' + site + '">'
        '<meta property="og:type" content="website">'
        '<meta property="og:site_name" content="Ballet l Ba7er">'
        '<meta property="og:title" content="' + og_title + '">'
        '<meta property="og:url" content="' + site + '">'
        '<meta property="og:description" content="' + desc.replace('"', '&quot;') + '">'
        '<meta property="og:locale" content="en_US">'
        '<meta property="og:locale:alternate" content="ar_LB">'
        '<meta property="og:image" content="' + site + 'og-image.jpg">'
        '<meta property="og:image:type" content="image/jpeg">'
        '<meta property="og:image:width" content="1200">'
        '<meta property="og:image:height" content="630">'
        '<meta property="og:image:alt" content="Blue tiles laid out into the sea off the Saida corniche, with the title Ballet l Ba7er">'
        '<meta name="twitter:card" content="summary_large_image">'
        '<meta name="twitter:title" content="' + og_title + '">'
        '<meta name="twitter:description" content="' + desc.replace('"', '&quot;') + '">'
        '<meta name="twitter:image" content="' + site + 'og-image.jpg">'
        '<link rel="icon" type="image/svg+xml" href="favicon.svg">'
        '<link rel="mask-icon" href="favicon.svg" color="#0b3a4f">'
        # install to home screen: the manifest, the iOS icon and full-screen launch
        '<link rel="manifest" href="manifest.webmanifest">'
        '<link rel="apple-touch-icon" href="apple-touch-icon.png">'
        '<meta name="mobile-web-app-capable" content="yes">'
        '<meta name="apple-mobile-web-app-capable" content="yes">'
        '<meta name="apple-mobile-web-app-title" content="Ballet l Ba7er">'
        '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">'
        '<link rel="sitemap" type="application/xml" href="sitemap.xml">'
        '<script type="application/ld+json">' + jsonld + '</script>'
        + umami + HEAD_RESET)
    page = ('<!doctype html><html lang="en"><head>' + head + '</head><body>'
            + body + '</body></html>')
    if not os.path.isdir('dist/standalone'):
        os.makedirs('dist/standalone')
    io.open('dist/standalone/index.html', 'w', encoding='utf-8').write(page)
    # docs/ is what GitHub Pages serves, so the deployed page is a build output
    # and can never drift from the source.
    if not os.path.isdir('docs'):
        os.makedirs('docs')
    io.open('docs/index.html', 'w', encoding='utf-8').write(page)
    io.open('docs/.nojekyll', 'w', encoding='utf-8').write('')
    # the custom domain GitHub Pages serves the game on, taken from `site`
    io.open('docs/CNAME', 'w', encoding='utf-8').write(site.split('//', 1)[1].strip('/') + '\n')
    for name in ('favicon.svg', 'logo-trowel.svg', 'manifest.webmanifest', 'sw.js'):
        src = os.path.join('brand', name)
        if os.path.exists(src):
            io.open(os.path.join('docs', name), 'w', encoding='utf-8').write(
                io.open(src, encoding='utf-8').read())
    # the ad list ships with the game; the CMS (cms.html) deliberately does not
    # -- it is the owner's tool and is opened locally from the repo
    # skins.json (how the mason and the regulars look) ships the same way,
    # and beside the local standalone build so it can be tested
    for name in ('ads.json', 'skins.json'):
        if os.path.exists(name):
            for out in ('docs', 'dist/standalone'):
                io.open(os.path.join(out, name), 'w', encoding='utf-8').write(
                    io.open(name, encoding='utf-8').read())
    # the link-preview image and the app icons (binary: copied byte for byte)
    for name in ('og-image.jpg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'):
        if os.path.exists(os.path.join('brand', name)):
            with open(os.path.join('brand', name), 'rb') as src, open(os.path.join('docs', name), 'wb') as dst:
                dst.write(src.read())
    # the Whish Money logo for the kiosk sign and the in-game Whish app. The
    # game falls back to a text wordmark when neither file is there. Also
    # copied next to the local standalone build so it shows when testing.
    for name in ('whish-logo.svg', 'whish-logo.png'):
        src = os.path.join('brand', name)
        for out in ('docs', 'dist/standalone'):
            dst = os.path.join(out, name)
            if os.path.exists(src):
                with open(src, 'rb') as a, open(dst, 'wb') as b:
                    b.write(a.read())
            elif os.path.exists(dst):
                os.remove(dst)
    # for search engines and AI assistants: the about page is the words the
    # canvas cannot give them; robots.txt, the sitemap and llms.txt point at it
    for name in ('robots.txt', 'sitemap.xml', 'llms.txt'):
        io.open(os.path.join('docs', name), 'w', encoding='utf-8').write(
            io.open(os.path.join('seo', name), encoding='utf-8').read())
    if not os.path.isdir('docs/about'):
        os.makedirs('docs/about')
    io.open('docs/about/index.html', 'w', encoding='utf-8').write(
        io.open('seo/about.html', encoding='utf-8').read())
    for stale in ('docs/cms.html', 'docs/ads.js'):
        if os.path.exists(stale):
            os.remove(stale)
    print('standalone/index.html + docs/index.html %.1f KB'
          ' (three.js inlined; fonts still from Google)' % (len(page) / 1024.0))
else:
    print('standalone skipped: %s not found' % THREE_SRC)

print('artifact.html %.1f KB' % (len(art) / 1024.0))
PY
