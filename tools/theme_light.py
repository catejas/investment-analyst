#!/usr/bin/env python3
"""Build 54: light by default, whatever the phone's dark mode; dark only when
chosen in Setup (html.dark, localStorage eq.theme = 'dark'). A warm ivory
background and white cards, so the pastel colour of each area sits on it.
Run on index.html and ipo/index.html (make_ipo.py runs it on ipo/)."""
import sys, re

def apply(s):
    # the light palette becomes the default; the navy one is html.dark
    s = re.sub(r'@media \(prefers-color-scheme: light\)\{(\s*):root\{', r'@media all{\1html:not(.dark){', s)
    s = re.sub(r'<meta name="theme-color" content="#0B1F3B" media="\(prefers-color-scheme: dark\)">\n<meta name="theme-color" content="#F1F4F9" media="\(prefers-color-scheme: light\)">',
               '<meta name="theme-color" content="#F6F4EF">', s)
    # warm ivory instead of the cool grey-blue
    s = s.replace('html:not(.dark){ --bg:#F1F4F9; --bg2:#FFFFFF; --surf:#FFFFFF; --surf2:#F6F8FC; --line:#DCE4EE;',
                  'html:not(.dark){ --bg:#F6F4EF; --bg2:#FFFFFF; --surf:#FFFFFF; --surf2:#FAF8F4; --line:#E4DED3;')
    s = s.replace('--grad-head:linear-gradient(160deg,#FFFFFF 0%,#F4F7FC 100%);', '--grad-head:linear-gradient(160deg,#FFFFFF 0%,#FAF8F4 100%);')
    if 'eq.theme' not in s.split('</head>')[0]:
        s = s.replace('<style>', "<script>try{ if(localStorage.getItem('eq.theme') === 'dark') document.documentElement.classList.add('dark'); }catch(e){}</script>\n<style>", 1)
    return s

if __name__ == '__main__':
    for f in sys.argv[1:]:
        t = open(f, encoding='utf-8').read(); u = apply(t)
        open(f, 'w', encoding='utf-8').write(u)
        print(f, 'light default:', u.count('html:not(.dark){'), 'blocks')
