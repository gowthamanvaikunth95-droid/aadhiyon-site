#!/usr/bin/env python3
"""Build client/index.html (path-routed, data from the Aadhiyon admin API) from site/index.html."""
import re, pathlib, shutil
root = pathlib.Path(__file__).resolve().parent.parent
s = (root / 'site/index.html').read_text(encoding='utf-8')

def section(rid):
    i = s.index(f'<section data-route="{rid}"')
    nxt = s.find('<section data-route="', i + 10)
    end = nxt if nxt != -1 else s.index('</main>')
    return s[i:end]

head = s[:s.index('<main id="main">')]
footer = s[s.index('</main>'):s.index('<script type="module">')]
home = section('home')
static = ''.join(section(r) for r in ['how-we-verify', 'contact', 'legal', 'staff'])

# --- home: brand list rendered from the API
home = re.sub(r'<ul class="brandlist">.*?</ul>', '<ul class="brandlist" data-brandlist aria-busy="true"><li class="small">Loading participating brands…</li></ul>', home, flags=re.S)
home = home.replace('<br>Morrow Pantry and Nila Grove are fictional design examples.', '')

# --- staff page: real admin sign-in
static = re.sub(r'<section data-route="staff" hidden>.*?</section></section>',
  '<section data-route="staff" hidden><section><div class="wrap" style="max-width:720px"><div class="eyebrow">Admin access</div>'
  '<h1 style="font-size:44px">Staff sign-in.</h1><p class="lead">Aadhiyon staff manage brands, batches and evidence in the admin workspace. Access is by invitation only.</p>'
  '<div class="row"><a class="btn forest" data-admin-link href="#">Go to staff sign-in</a><a class="btn" href="/">Back to home</a></div></div></section></section>', static, flags=re.S)

# --- contact form: connected
static = static.replace('<form class="card enquiry" novalidate data-endpoint>', '<form class="card enquiry" novalidate data-endpoint="enquiries">')
static = static.replace('<p class="small" style="margin-top:12px">Design preview: this form does not send messages yet.</p>', '')

dyn = ('<section data-route="brand" hidden><div data-view></div></section>'
       '<section data-route="batch" hidden><div data-view></div></section>'
       '<section data-route="evidence" hidden><div data-view></div></section>'
       '<section data-route="notfound" hidden><section><div class="wrap" style="max-width:720px"><div class="eyebrow">Not found</div>'
       '<h1 style="font-size:44px">We could not find that page.</h1><p class="lead" data-nf-msg>The link may be incomplete, or the record is no longer published.</p>'
       '<div class="row"><a class="btn primary" href="/#home--brands">Find your brand</a><a class="btn" href="/contact/">Contact us</a></div></div></section></section>')

body = '<main id="main">\n' + home + dyn + static + footer

# --- links: hash routes -> paths
paths = {'home': '/', 'about': '/about/', 'how-we-verify': '/how-we-verify/', 'contact': '/contact/', 'legal': '/legal/', 'staff': '/staff/'}
def fix(m):
    h = m.group(1)
    rid, _, anchor = h.partition('--')
    if rid not in paths: return m.group(0)
    return f'href="{paths[rid]}' + (f'#{h}' if anchor else '') + '"'
page = head + body
page = re.sub(r'href="#([a-z0-9-]+)"', fix, page)
page = page.replace('href="/#home--main"', 'href="#main"')
page = page.replace('src="img/', 'src="/img/').replace('href="img/', 'href="/img/')
page = page.replace('<title>Aadhiyon website preview</title>', '<title>Aadhiyon · We follow the product. You see the proof.</title>\n<meta name="aadhiyon-api" content="https://admin.aadhiyon.com">\n<meta name="robots" content="noindex">')
page = re.sub(r'<meta name="claude:search"[^>]*>\n?', '', page)
# contact details (user, 21 Dec 2026)
page = page.replace('Email: <span class="ph" title="Placeholder: to be supplied before launch">To be added: contact email</span>', 'Email: <a href="mailto:admin@aadhiyon.com">admin@aadhiyon.com</a>')
page = page.replace('Phone: <span class="ph" title="Placeholder: to be supplied before launch">To be added: phone number</span>', 'Phone: <a href="tel:+919019549925">+91 90195 49925</a>')
# company details from the LLP certificate of incorporation (15 Oct 2026)
page = page.replace('<span class="ph" title="Placeholder: to be supplied before launch">To be added: registered address</span>', 'No. 39, R K Mills, C Colony, Peelamedu, Coimbatore 641004, Tamil Nadu, India')
page = page.replace('<span class="ph" title="Placeholder: to be supplied before launch">To be added: registered company name</span>', 'Aadhiyon LLP (LLPIN ADD-2837)')
# About page removed (user, 21 Dec 2026)
page = page.replace('<a href="/about/">About us</a>', '').replace('<a class="btn" href="/about/">Meet Aadhiyon</a>', '').replace('<a href="/about/">About</a>', '')
assert '/about/' not in page
# mascot is named Aadhiyon (user, 21 Dec 2026)
page = page.replace('Adion, the Aadhiyon elephant mascot', 'Aadhiyon, the elephant mascot').replace('Adion', 'Aadhiyon')
page += '<script type="module" src="/app.js"></script>\n</body>\n</html>\n'

out = root / 'client'
out.mkdir(exist_ok=True)
(out / 'index.html').write_text(page, encoding='utf-8')
if (out / 'img').exists(): shutil.rmtree(out / 'img')
shutil.copytree(root / 'site/img', out / 'img')
print('ok', len(page))
