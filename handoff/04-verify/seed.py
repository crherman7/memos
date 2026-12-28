# Seed admin, alice (memos + attachments + comment + reference) and write alice's export to argv[2].
import sys,base64; sys.path.insert(0,"/tmp/vprobe")
from lib import *
s=S(sys.argv[1])
s.signup("admin"); a=s.signin("admin")
for u in ("alice","carol","dave","erin","frank","gina","stranger"): s.signup(u,a)
al=s.signin("alice")
att=s.call("POST","/api/attachments",{"filename":"board.txt","type":"text/plain","content":base64.b64encode(b"hello board").decode()},al); assert "error" not in att,att
ms=[]
for i in range(38):
    m=s.call("POST","/api/memos",{"content":f"memo {i} #work","visibility":"PRIVATE"},al); assert "error" not in m,m; ms.append(m)
p=s.call("POST","/api/memos",{"content":"parent with file","visibility":"PRIVATE","attachments":[{"name":att["name"]}],"relations":[{"type":"REFERENCE","relatedMemo":{"name":ms[0]["name"]}}]},al); assert "error" not in p,p
c=s.call("POST",f"/api/{p['name']}/comments",{"content":"a comment","visibility":"PRIVATE"},al)
if "error" in c: c=s.call("POST",f"/api/memos",{"content":"a comment","visibility":"PRIVATE","parent":p["name"]},al)
assert "error" not in c,c
data=s.call("GET","/file/users/alice/export",None,a,raw=True)
open(sys.argv[2],"wb").write(data); print("export bytes",len(data))
