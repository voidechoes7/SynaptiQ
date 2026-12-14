"""Extract only data from an authorized local v1 edition for offline preservation."""
import hashlib,json,re,sys,zipfile
from pathlib import Path
source,dest=map(Path,sys.argv[1:3])
with source.open('rb') as f:
    if hashlib.file_digest(f,'sha256').hexdigest()!='5feb71a2d268022611d0541af38c7406e220669809fff5d3cf6c438bfa41d533':
        raise ValueError('Unsupported original edition')
def add(z,name,data):
    info=zipfile.ZipInfo(name)
    info.create_system=3
    info.external_attr=0o600<<16
    z.writestr(info,data)
with zipfile.ZipFile(source) as old,zipfile.ZipFile(dest,'x') as new:
    for name in sorted(old.namelist()):
        if not name.startswith('assets/www/'):continue
        path=name[11:]
        if re.fullmatch(r"step[123]/index.html",path):
            c=json.loads(re.search(r'<script id="cfg" type="application/json">([\s\S]*?)</script>',old.read(name).decode())[1])
            data={k:c[k] for k in ['banks','families','subjects','systems','topics','diffs','q','labs','topicLibs']}
            data['lib']={k:c['lib'][k] for k in ['arts','paths','sources','prac']}
            add(new,path.replace('index.html','data.json'),json.dumps(data,ensure_ascii=False,separators=(',',':')).encode())
        elif re.fullmatch(r'(?:img/.+\.(?:avif|mp3|webp)|step[123]/data/d-.+\.bin|shared/L-.+\.bin)',path):
            add(new,path,old.read(name))
with dest.open('rb') as f:
    print(dest.stat().st_size,hashlib.sha256(b''.join(hashlib.sha256(b).digest() for b in iter(lambda:f.read(1048576),b''))).hexdigest())
