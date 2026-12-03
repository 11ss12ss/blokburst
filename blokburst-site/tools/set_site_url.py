#!/usr/bin/env python3
"""Change the site's web address everywhere at once.

When you buy a custom domain, run this once from the site folder:

    python3 tools/set_site_url.py https://yourdomain.com
    python3 tools/build_site.py          # rebuild the game page

It finds the address the site currently uses (from robots.txt) and replaces
it, in every page, the sitemap, robots.txt and the build templates, with the
new one. Safe to run more than once.
"""
import os, sys, re

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def current_base():
    txt = open(os.path.join(root, 'robots.txt')).read()
    m = re.search(r'Sitemap:\s*(https?://[^/\s]+)', txt)
    if not m:
        sys.exit('Could not find the current address in robots.txt')
    return m.group(1)

def main():
    if len(sys.argv) != 2:
        sys.exit('Usage: python3 tools/set_site_url.py https://yourdomain.com')
    new = sys.argv[1].rstrip('/')
    if not re.match(r'^https://[^/\s]+$', new):
        sys.exit('Please give a full address like https://yourdomain.com (no trailing path).')
    old = current_base()
    if old == new:
        print('Already set to', new); return

    # Files that may contain the address.
    targets = []
    for dirpath, dirs, files in os.walk(root):
        if '.git' in dirpath:
            continue
        for fn in files:
            if fn.endswith(('.html', '.xml', '.txt', '.py', '.webmanifest')):
                targets.append(os.path.join(dirpath, fn))

    changed = 0
    for path in targets:
        if os.path.abspath(path) == os.path.abspath(__file__):
            continue
        s = open(path, encoding='utf-8').read()
        if old in s:
            open(path, 'w', encoding='utf-8').write(s.replace(old, new))
            changed += 1
            print('updated', os.path.relpath(path, root))

    print(f'\nDone. {old} -> {new} in {changed} file(s).')
    print('Now run:  python3 tools/build_site.py')
    print('Then re-upload the site and, on your new domain, redirect the old')
    print('.vercel.app address to it so search rankings stay in one place.')

if __name__ == '__main__':
    main()
