from playwright.sync_api import sync_playwright
W='<path d="M4 17q4-3 8 0t8 0 8 0v11H4z" fill="#10b981"/><path d="M11 6v22M21 6v22" stroke="#fff" stroke-width="3"/>'
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for f,z,inner in(('res/mipmap-xxxhdpi/ic_launcher.png',192,'<rect width="32" height="32" rx="6" fill="#0a192f"/>'+W),('res/drawable-xxxhdpi/ic_fg.png',432,f'<g transform="translate(8 7.5) scale(.5)">{W}</g>')):
        p=b.new_page(viewport={'width':z,'height':z}); p.set_content(f'<style>body{{margin:0}}</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%">{inner}</svg>'); p.screenshot(path=f,omit_background=True)
