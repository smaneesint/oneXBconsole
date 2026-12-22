# usage: python3 -I il.py <exe> <TypeName substring> [method substring]
import sys,dnfile
from dncil.cil.body import CilMethodBody
from dncil.cil.body.reader import CilMethodBodyReaderBase
from dncil.clr.token import Token, StringToken, InvalidToken
from dncil.cil.error import MethodBodyFormatError
class R(CilMethodBodyReaderBase):
    def __init__(s,pe,rva): s.pe=pe; s.off=pe.get_offset_from_rva(rva)
    def read(s,n): b=s.pe.get_data(s.pe.get_rva_from_offset(s.off),n); s.off+=n; return b
    def tell(s): return s.off
    def seek(s,o): s.off=o; return o
pe=dnfile.dnPE(sys.argv[1]); md=pe.net.mdtables; S=str
tdefs=list(md.TypeDef); mdefs=list(md.MethodDef)
def tokname(t):
    tab=t>>24; idx=(t&0xffffff)-1
    try:
        if tab==0x70: return '"'+str(pe.net.user_strings.get(t&0xffffff).value)+'"'
        if tab==0x06: return 'M:'+S(mdefs[idx].Name)+owner(idx)
        if tab==0x0A:
            r=md.MemberRef[idx]; p=r.Class.row; pn=S(getattr(p,'TypeName',getattr(p,'Name','?')))
            return 'R:'+pn+'::'+S(r.Name)
        if tab==0x04: return 'F:'+S(md.Field[idx].Name)
        if tab in (0x01,0x02): r=(md.TypeRef if tab==1 else md.TypeDef)[idx]; return 'T:'+S(r.TypeNamespace)+'.'+S(r.TypeName)
        if tab==0x2B: return 'MS:'+tokname(md.MethodSpec[idx].Method.row_index | (0x06000000 if md.MethodSpec[idx].Method.table.name=='MethodDef' else 0x0A000000))
    except Exception as e: return hex(t)
    return hex(t)
own={}
for ti,t in enumerate(tdefs):
    for m in t.MethodList: own[m.row_index-1]=S(t.TypeNamespace)+'.'+S(t.TypeName)
def owner(i): return ' ('+own.get(i,'?')+')'
want=sys.argv[2]; msub=sys.argv[3] if len(sys.argv)>3 else ''
for i,m in enumerate(mdefs):
    o=own.get(i,'')
    if want not in o or msub not in S(m.Name) or not m.Rva: continue
    print(f'\n### {o}::{S(m.Name)}')
    try:
        body=CilMethodBody(R(pe,m.Rva))
        for ins in body.instructions:
            a=''
            if isinstance(ins.operand,(Token,StringToken)) or (hasattr(ins.operand,'value') and isinstance(getattr(ins.operand,'value',None),int) and ins.opcode.operand_type.name in('InlineMethod','InlineField','InlineString','InlineType','InlineTok')):
                a=tokname(ins.operand.value)
            else: a='' if ins.operand is None else str(ins.operand)
            print(f'  {ins.opcode.name} {a}')
    except Exception as e: print('  err',e)
