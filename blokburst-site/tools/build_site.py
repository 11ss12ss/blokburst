"""Builds the Blokburst website from the single-file game.
Usage: python3 tools/build_site.py path/to/blokburst.html
Writes index.html, legal.html and js/legal-content.js next to this tools folder."""
import re, sys, os, json
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'tools', 'game-source.html')).read()

def rep(s, a, b, count=1):
    n = s.count(a)
    if n != count: raise SystemExit(f'Expected {count} of: {a[:70]!r}, found {n}')
    return s.replace(a, b)

# ---------- legal text, adjusted for the real website ----------
i = src.index('const LEGAL={'); j = src.index('\n};\n', i) + 3
legal = src[i:j]
legal = rep(legal, "<li><b>Account:</b> your username, an internal account ID from the sign-in you used to open Blokburst, and when you joined. We don't collect your real name, email address, phone number or location.</li>",
  "<li><b>Account:</b> your email address and password (stored securely by our sign-in provider, never readable by us), or your Google account email if you sign in with Google, plus your username and when you joined. We use your email only for signing in, account recovery and important account notices. We don't collect your real name, phone number or location.</li>")
legal = rep(legal, "Blokburst runs on a third-party hosting platform that stores this data and handles sign-in under its own privacy policy.",
  "Blokburst uses Supabase to store game data and handle sign-in, and Vercel to host the website. They process data for us under their own privacy policies.")
legal = rep(legal, "<p>You sign in through the account you used to open Blokburst. Keep that account secure and don't share it.",
  "<p>Keep your password secure and don't share your account.")
legal = rep(legal, "Account data is kept until you delete your account.", "Account data, including your email address, is kept until you delete your account.")
head_consts = ("const MIN_AGE=13,LEGAL_DATE='December 2, 2026';\n"
  "const LEGAL_CONTACT=(window.BB_CONFIG&&window.BB_CONFIG.LEGAL_CONTACT)||'';\n"
  "const LEGAL_PLACE=(window.BB_CONFIG&&window.BB_CONFIG.LEGAL_PLACE)||'[your country or state]';\n"
  "const LEGAL_MAIL=LEGAL_CONTACT?('<a href=\"mailto:'+LEGAL_CONTACT+'\">'+LEGAL_CONTACT+'</a>'):'';\n"
  "const LEGAL_REACH=LEGAL_CONTACT?('email '+LEGAL_MAIL+', or use <b>Report a concern</b> under Safety'):'use <b>Report a concern</b> under Safety';\n")
open(os.path.join(root, 'js', 'legal-content.js'), 'w').write('/* Generated from the game by tools/build_site.py */\n' + head_consts + legal.replace('const LEGAL=', 'window.LEGAL=') + '\n')

# ---------- the game ----------
g = src
g = rep(g, "No password needed. Your account is tied to the sign-in you used to open this page.", "Signed in as ${esc(window.BB_SITE?BB_SITE.email:'')}. Pick the name other players will see.")
g = rep(g, "Accounts aren\\'t available right now. Make sure you\\'re signed in, then reload the page.", "Blokburst can\\'t connect right now. Check your internet connection, then reload the page.")
gi = g.index('const LEGAL={'); gj = g.index('\n};\n', gi) + 3
g = g[:gi] + legal + g[gj:]
g = rep(g, '<script>\n', '<script src="/js/config.js"></script>\n<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>\n<script src="/js/supabase-adapter.js"></script>\n<script>\n')
g = rep(g, '<title>Blokburst</title>', '<title>Blokburst</title>\n<meta name="description" content="Blokburst is a free place to build games out of parts, script them with Lua, and play what other players make. Free, no ads, for players 13 and up.">')
g = rep(g, '<title>Blokburst</title>', '<title>Blokburst</title>\n' + open(os.path.join(root, 'tools', 'pwa-head.html')).read())
open(os.path.join(root, 'index.html'), 'w').write(g)
print('Built index.html, js/legal-content.js')
