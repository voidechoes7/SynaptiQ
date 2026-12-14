"""One-file offline version for desktop browsers. No server, network or account."""
from pathlib import Path
import re,base64
root=Path('www')
def data(name):
    return 'data:image/svg+xml;base64,'+base64.b64encode((root/name).read_bytes()).decode()
def render():
    doc=(root/'index.html').read_text()
    css=(root/'ui.css').read_text()
    code='\n'.join(re.sub(r'^import .*?$|^export ', '',(root/name).read_text(),flags=re.M) for name in ['core.js','bank.js','app.js'])
    code=code.replace("</script>",r"<\/script>")
    doc=doc.replace('<link rel="stylesheet" href="ui.css">','<style>'+css+'</style>').replace('<link rel="manifest" href="app.webmanifest">','')
    doc=doc.replace('<script type="module" src="app.js"></script>','<script type="module">'+code+'</script>').replace('mark.svg',data('mark.svg'))
    import hashlib
    digest=base64.b64encode(hashlib.sha256(doc.split('<script type="module">')[1].rsplit('</script>',1)[0].encode()).digest()).decode()
    return doc.replace("script-src 'self'", "script-src 'sha256-"+digest+"'").replace("connect-src 'self'","connect-src 'none'")
if __name__=='__main__':
    Path('out').mkdir(exist_ok=True)
    Path('out/SynaptiQ.html').write_bytes(render().encode())
