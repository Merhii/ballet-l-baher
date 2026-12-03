# Windows twin of build.sh, for machines without Python. Same outputs, byte for
# byte (CI checks this):
#   dist/artifact.html, dist/local.html, dist/standalone/index.html, docs/index.html
# plus the files docs/ serves beside the game (icons, ads.json, skins.json, the
# SEO files from seo/). The CMS stays out of docs/ on purpose.
# Keep this file ASCII: Windows PowerShell 5.1 reads a BOM-less script as ANSI
# and would garble literal Arabic, so non-ASCII text is spelled in code points.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Read-Text($p) {
  # LF only, like Python's text mode, so a CRLF checkout builds the same page
  [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot $p), $utf8).Replace("`r`n", "`n")
}
function Write-Text($p, $s) {
  $full = Join-Path $PSScriptRoot $p
  $dir = Split-Path $full
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
  [System.IO.File]::WriteAllText($full, $s, $utf8)
}
function Copy-Bytes($from, $to) {
  $dir = Split-Path (Join-Path $PSScriptRoot $to)
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
  Copy-Item -LiteralPath $from -Destination $to -Force
}
# .Replace() swaps every match; build.sh swaps only the first for these
function Replace-First($s, $old, $new) {
  $i = $s.IndexOf($old, [System.StringComparison]::Ordinal)
  if ($i -lt 0) { return $s }
  return $s.Substring(0, $i) + $new + $s.Substring($i + $old.Length)
}

$order = 'ads.js', 'physics.js', 'world.js', 'hud.js', 'skins.js', 'rooms.js', 'game.js'
$missing = @($order | Where-Object { -not (Test-Path $_) })
if ($missing.Count) { throw ('missing module(s): ' + ($missing -join ', ')) }
$mods = foreach ($f in $order) { "/* ==== $f ==== */`n" + (Read-Text $f) }
$blob = $mods -join "`n"
$art = (Read-Text 'shell.html').Replace('__MODULES__', $blob)
Write-Text 'dist/artifact.html' $art

# Mirror the reset the artifact host injects, so local.html behaves like the
# published page rather than subtly differently.
$reset = '<style>:root{color-scheme:light}body{margin:0;font:14px system-ui,sans-serif;background:#faf9f7}img{max-width:100%}[hidden]{display:none!important}</style>'
$local = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' + $reset + '</head><body>' + $art + '</body></html>'
Write-Text 'dist/local.html' $local

# ---- dist/standalone/index.html : the deployable build -----------------------
$threeSrc = 'test/vendor/three.min.js'
if (Test-Path $threeSrc) {
  $cdn = '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>'
  $body = $art.Replace($cdn, "<script>/* three.js r128 (MIT) */`n" + (Read-Text $threeSrc) + "`n</script>")
  if ($body.Contains('cdnjs')) { throw 'standalone build still references a CDN' }

  $dash = [string][char]0x2014
  # the Arabic name of the game
  $ar = -join [char[]](0x0628,0x0644,0x0651,0x0637,0x20,0x0627,0x0644,0x0628,0x062D,0x0631)
  $desc = 'Free 3D browser game of the Lebanese saying ' + $ar + ', "go tile the sea". Lay tiles over the ' +
    'Mediterranean off the Saida corniche while the waves take them back.'
  $descAttr = $desc.Replace('"', '&quot;')
  # where the game lives: link previews need absolute URLs. Change here for a new domain.
  $site = 'https://balletlba7er.com/'
  $domain = $site -replace '^https?://', '' -replace '/$', ''
  $ogTitle = 'Ballet l Ba7er ' + $dash + ' ' + $ar
  # the browser-tab and search-result title: name, Arabic name, and what it is
  $pageTitle = 'Ballet l Ba7er (' + $ar + ') ' + $dash + ' Tile the Sea, a Free 3D Browser Game'
  # search engines and AI assistants: structured data, plus the crawlable
  # files (about page, robots.txt, sitemap.xml, llms.txt) in seo/
  $jsonld = (Read-Text 'seo/game.jsonld').Trim()
  if ($jsonld.Contains('</')) { throw 'seo/game.jsonld must not contain "</"' }
  # the canvas has no words a crawler can read: the shell's title goes, the
  # real one is set in <head>, and a plain summary with a link to the about
  # page sits in the page for anyone (or anything) that cannot run the game
  $body = Replace-First $body '<title>Ballet l Ba7er</title>' ''
  $body = Replace-First $body '<div id="fatal" hidden>' (
    '<noscript><div style="position:fixed;inset:0;z-index:95;display:grid;place-content:center;' +
    'gap:10px;padding:24px;background:#0b3a4f;color:#edf6f3;text-align:center">' +
    '<h1 style="margin:0;color:#f2b733">Ballet l Ba7er ' + $dash + ' ' + $ar + '</h1>' +
    '<p style="max-width:42ch;margin:0 auto;font-size:17px;line-height:1.5">A free 3D browser game ' +
    'of the Lebanese saying "go tile the sea": lay tiles out over the Mediterranean off the ' +
    'Saida corniche while the waves take them back. It needs JavaScript and WebGL to run.</p>' +
    '<p><a href="about/" style="color:#f2b733">About the game, the saying and how to play</a></p>' +
    "</div></noscript>`n<div id=`"fatal`" hidden>")
  $body = Replace-First $body 'or switch hardware acceleration back on.</p>' (
    "or switch hardware acceleration back on.</p>`n  <p><a href=`"about/`" style=`"color:#f2b733`">" +
    'About the game and how to play</a></p>')

  # Umami visitor stats (no cookies). Empty ID means no tracking script.
  # data-domains keeps localhost and file:// test runs out of the numbers.
  $umamiId = 'cced7f31-6f7d-4f6a-a614-279b909d1dc3'
  $umamiSrc = 'https://cloud.umami.is/script.js'
  $umami = ''
  if ($umamiId) {
    $umami = '<script defer src="' + $umamiSrc + '" data-website-id="' + $umamiId + '" data-domains="' + $domain + '"></script>'
  }

  $head = '<meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    '<title>' + $pageTitle + '</title>' +
    '<meta name="description" content="' + $descAttr + '">' +
    '<meta name="robots" content="index,follow,max-image-preview:large">' +
    '<meta name="author" content="Karim Merhi">' +
    '<meta name="theme-color" content="#0b3a4f">' +
    '<link rel="canonical" href="' + $site + '">' +
    '<meta property="og:type" content="website">' +
    '<meta property="og:site_name" content="Ballet l Ba7er">' +
    '<meta property="og:title" content="' + $ogTitle + '">' +
    '<meta property="og:url" content="' + $site + '">' +
    '<meta property="og:description" content="' + $descAttr + '">' +
    '<meta property="og:locale" content="en_US">' +
    '<meta property="og:locale:alternate" content="ar_LB">' +
    '<meta property="og:image" content="' + $site + 'og-image.jpg">' +
    '<meta property="og:image:type" content="image/jpeg">' +
    '<meta property="og:image:width" content="1200">' +
    '<meta property="og:image:height" content="630">' +
    '<meta property="og:image:alt" content="Blue tiles laid out into the sea off the Saida corniche, with the title Ballet l Ba7er">' +
    '<meta name="twitter:card" content="summary_large_image">' +
    '<meta name="twitter:title" content="' + $ogTitle + '">' +
    '<meta name="twitter:description" content="' + $descAttr + '">' +
    '<meta name="twitter:image" content="' + $site + 'og-image.jpg">' +
    '<link rel="icon" type="image/svg+xml" href="favicon.svg">' +
    '<link rel="mask-icon" href="favicon.svg" color="#0b3a4f">' +
    '<link rel="manifest" href="manifest.webmanifest">' +
    '<link rel="apple-touch-icon" href="apple-touch-icon.png">' +
    '<meta name="mobile-web-app-capable" content="yes">' +
    '<meta name="apple-mobile-web-app-capable" content="yes">' +
    '<meta name="apple-mobile-web-app-title" content="Ballet l Ba7er">' +
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">' +
    '<link rel="sitemap" type="application/xml" href="sitemap.xml">' +
    '<script type="application/ld+json">' + $jsonld + '</script>' +
    $umami + $reset
  $page = '<!doctype html><html lang="en"><head>' + $head + '</head><body>' + $body + '</body></html>'
  Write-Text 'dist/standalone/index.html' $page
  # docs/ is what GitHub Pages serves, so the deployed page is a build output
  # and can never drift from the source.
  Write-Text 'docs/index.html' $page
  Write-Text 'docs/.nojekyll' ''
  # the custom domain GitHub Pages serves the game on, taken from $site
  Write-Text 'docs/CNAME' ($domain + "`n")
  foreach ($n in 'favicon.svg', 'logo-trowel.svg', 'manifest.webmanifest', 'sw.js') {
    if (Test-Path "brand/$n") { Write-Text "docs/$n" (Read-Text "brand/$n") }
  }
  # the ad list ships with the game; the CMS (cms.html) deliberately does not:
  # it is the owner's tool, opened locally from the repo. skins.json ships the
  # same way, and both go beside the local standalone build so it can be tested
  foreach ($n in 'ads.json', 'skins.json') {
    if (Test-Path $n) {
      foreach ($out in 'docs', 'dist/standalone') { Write-Text "$out/$n" (Read-Text $n) }
    }
  }
  # the link-preview image and the app icons (binary: copied, not re-encoded)
  foreach ($n in 'og-image.jpg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png') {
    if (Test-Path "brand/$n") { Copy-Bytes "brand/$n" "docs/$n" }
  }
  # the Whish Money logo for the kiosk sign and the in-game Whish app; the game
  # falls back to a text wordmark when neither file is there
  foreach ($n in 'whish-logo.svg', 'whish-logo.png') {
    foreach ($out in 'docs', 'dist/standalone') {
      if (Test-Path "brand/$n") { Copy-Bytes "brand/$n" "$out/$n" }
      elseif (Test-Path "$out/$n") { Remove-Item "$out/$n" }
    }
  }
  # for search engines and AI assistants: the about page is the words the
  # canvas cannot give them; robots.txt, the sitemap and llms.txt point at it
  foreach ($n in 'robots.txt', 'sitemap.xml', 'llms.txt') { Write-Text "docs/$n" (Read-Text "seo/$n") }
  Write-Text 'docs/about/index.html' (Read-Text 'seo/about.html')
  foreach ($n in 'docs/cms.html', 'docs/ads.js') { if (Test-Path $n) { Remove-Item $n } }
  'standalone/index.html + docs/index.html {0:N1} KB (three.js inlined; fonts still from Google)' -f ($page.Length / 1024)
} else {
  "standalone skipped: $threeSrc not found"
}
'artifact.html {0:N1} KB' -f ($art.Length / 1024)
