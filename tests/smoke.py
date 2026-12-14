from playwright.sync_api import sync_playwright
import http.server,threading,functools
from pathlib import Path
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory='www'))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
    browser=p.chromium.launch()
    for url in [Path('out/SynaptiQ.html').resolve().as_uri(),f'http://127.0.0.1:{server.server_port}/']:
        page=browser.new_page(viewport={'width':390,'height':844})
        errors=[]
        page.on('pageerror',lambda err: errors.append(str(err)))
        page.goto(url)
        page.fill('#user','fixture')
        page.fill('#pw','test-only-strong-fixture')
        page.fill('#repeat','test-only-strong-fixture')
        page.click('#login button')
        page.wait_for_selector('#files')
        if url.startswith('http'):
            page.evaluate('navigator.serviceWorker.ready.then(()=>true)')
            page.context.set_offline(True)
        page.click('#lock')
        page.wait_for_selector('#user')
        assert page.locator('#repeat').count()==0
        page.fill('#user','fixture')
        page.fill('#pw','test-only-strong-fixture')
        page.click('#login button')
        page.wait_for_selector('#files')
        assert not errors,errors
        page.close()
server.shutdown()
