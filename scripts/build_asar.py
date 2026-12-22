# usage: python3 -I build_asar.py <orig.asar> <out.asar> <asar-path>=<replacement file> ...
import struct,json,hashlib,sys
src,dst=sys.argv[1],sys.argv[2]; repl=dict(a.split('=',1) for a in sys.argv[3:])
d=open(src,'rb').read(); a,hsz,b,jl=struct.unpack('<4I',d[:16]); hdr=json.loads(d[16:16+jl]); base=8+hsz; data=d[base:]
def node(p):
    n=hdr
    for part in p.strip('/').split('/'): n=n['files'][part]
    return n
# collect all packed file nodes, rebuild data in original offset order
nodes=[]
def walk(n):
    for v in n.get('files',{}).values():
        if 'files' in v: walk(v)
        elif 'offset' in v and not v.get('unpacked'): nodes.append(v)
walk(hdr)
newbytes={id(node(p)):open(f,'rb').read() for p,f in repl.items()}
out=bytearray(); 
for v in sorted(nodes,key=lambda v:int(v['offset'])):
    o=int(v['offset']); x=newbytes.get(id(v), data[o:o+v['size']])
    v['offset']=str(len(out)); out+=x
    if id(v) in newbytes:
        bs=v['integrity']['blockSize']; v['size']=len(x); v['integrity']['hash']=hashlib.sha256(x).hexdigest()
        v['integrity']['blocks']=[hashlib.sha256(x[i:i+bs]).hexdigest() for i in range(0,len(x),bs)]
nh=json.dumps(hdr,separators=(',',':')).encode(); pad=(4-len(nh)%4)%4
payload=struct.pack('<I',len(nh))+nh+b'\0'*pad; hp=struct.pack('<I',len(payload))+payload
open(dst,'wb').write(struct.pack('<II',4,len(hp))+hp+out)
print('header_sha256',hashlib.sha256(nh).hexdigest())
# verify
d2=open(dst,'rb').read(); a,h2,_,j2=struct.unpack('<4I',d2[:16]); H=json.loads(d2[16:16+j2]); B=8+h2; bad=n=0
def chk(nd):
    global bad,n
    for v in nd.get('files',{}).values():
        if 'files' in v: chk(v)
        elif 'offset' in v and not v.get('unpacked'):
            o=B+int(v['offset']); n+=1; bad+=hashlib.sha256(d2[o:o+v['size']]).hexdigest()!=v['integrity']['hash']
chk(H); print('files',n,'bad',bad)
