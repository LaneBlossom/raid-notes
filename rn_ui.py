from pathlib import Path
import re

COVERS={'index.html','index-b.html','index-c.html','google-privacy.html'}
BUTTONS={
 'bis-check.html':{'demo':'secondary','openGearPhoto':'primary','addManualGear':'secondary','copyReferenceGear':'secondary','undoReferenceGear':'secondary','pickGearScreenshot':'primary','wornImportToggle':'secondary'},
 'm8s-tour.html':{'rn-tour-start':'primary'}, 'sched.html':{}, 'pool.html':{'glJoin':'adaptive','glMake':'adaptive'}, 'me.html':{'backupCopy':'primary','backupAck':'secondary'}
}
ASSET='rn_ui.css'
LINK='<link rel="stylesheet" href="rn_ui.css">'

def add_class(m, role):
    tag=m.group(0)
    if re.search(r'\bclass="',tag):
        return re.sub(r'\bclass="([^"]*)"',lambda c:'class="'+c.group(1)+' '+role+'"',tag,count=1)
    return tag[:-1]+' class="'+role+'">'

def apply_ui(html, name):
    if name == 'google-privacy.html':
        return html
    if name not in COVERS:
        html=re.sub(r'<h1\b[^>]*>',lambda m:add_class(m,'rn-ui-title'),html,count=1)
    # First real fixed-team heading in bis.html is inside a different route; use both scoped roles.
    if name=='bis.html':
        html=html.replace('<h1>BiS 配裝</h1>','<h1 class="rn-ui-title">BiS 配裝</h1>',1)
    # On very narrow menus use the existing monogram, retaining the accessible home name.
    html=re.sub(r'(<a[^>]*class="(?:gn-logo|logo)"[^>]*>[^<]*<i[^>]*></i>)RAID NOTES(</a>)',r'\1<span class="rn-ui-brand-wordmark">RAID NOTES</span>\2',html)
    # Real section roles only; exclude table headings, notes, and result-card titles.
    if name in {'sched.html','pool.html','me.html','bis-check.html'}:
        html=re.sub(r'<h2(?=(?: class="flow-title"| id="backupCodeTitle")|>我的(?:這週|團隊|出團|揪團群組)</h2>)[^>]*>',lambda m:add_class(m,'rn-ui-section'),html)
    # Older generated blank pages use the legacy disabled future-template button.
    html=html.replace('Object.keys(TPL).forEach(function(k){var t=TPL[k];var b=btn(t.name,"",t.desc,function(){if(t.soon)return;tset(k);if(k!=="blank"&&!get())set("party");location.reload()});if(t.soon){b.disabled=true;b.style.opacity=.55;b.style.cursor="not-allowed"}o.append(b)});','Object.keys(TPL).forEach(function(k){var t=TPL[k];if(t.soon)return;var b=btn(t.name,"",t.desc,function(){tset(k);if(k!=="blank"&&!get())set("party");location.reload()});o.append(b)});')
    # Named static controls only. Do not globally redefine form and table actions.
    buttons=BUTTONS.get(name,{})
    def button(m):
        k=re.search(r'\bid="([^"]+)"',m.group(0))
        if not k or k[1] not in buttons:
            return m.group(0)
        return add_class(m,'rn-ui-button rn-ui-'+buttons[k[1]])
    html=re.sub(r'<button\b[^>]*>',button,html)
    return html.replace('</head>',LINK+'</head>',1)

def install(source, output):
    (output/ASSET).write_bytes((source/ASSET).read_bytes())
    for f in sorted(output.glob('*.html')):
        t=f.read_text(encoding='utf-8-sig')
        if LINK in t:
            continue
        new=apply_ui(t,f.name)
        if new!=t:
            f.write_text(new,encoding='utf-8',newline='\n')
