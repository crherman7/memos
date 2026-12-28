import sys,base64; sys.path.insert(0,"/tmp/vprobe")
from lib import *
s=S("http://127.0.0.1:8081"); data=open("/tmp/vprobe/alice-cand.zip","rb").read()
a=s.signin("admin"); s.signup("henry",a)
T={u:s.signin(u) for u in ("carol","dave","gina","henry","stranger","erin")}
def by(u): return {x["content"]:x for x in s.memos(u,T[u])}
def atts(u): return s.call("GET","/api/attachments?pageSize=1000",None,T[u]).get("attachments",[])
for u in ("carol","dave","gina","erin"):
    b=by(u); p=b["parent with file"]; c=b["a comment"]
    rel=s.call("GET",f"/api/{p['name']}/relations",None,T[u]).get("relations",[])
    print(u,"comment under own parent:",c.get("parent")==p["name"],"references:",[(r["type"],r["relatedMemo"].get("snippet")) for r in rel if r["type"]=="REFERENCE"])
def imp(label,**kw): r=s.imp("henry",T["henry"],data,**kw); print("henry",label,counts(r),"memos",len(by("henry")),"attachments",len(atts("henry")))
imp("first"); derived=atts("henry")[0]["name"].split("/")[1]
for m in sorted(by("henry").values(),key=lambda x:x.get("parent") is None): s.call("DELETE","/api/"+m["name"],None,T["henry"])
print("henry after delete",len(by("henry")),len(atts("henry")))
r=s.call("POST",f"/api/attachments?attachmentId={derived}",{"filename":"squat.txt","type":"text/plain","content":base64.b64encode(b"squat").decode()},T["stranger"]); print("squat",r.get("name")==f"attachments/{derived}",r.get("error"))
before=s.call("GET",f"/api/attachments/{derived}",None,T["stranger"])
imp("after-squat"); 
for i in range(3): imp(f"replace{i}",policy="REPLACE")
print("squatter attachment untouched:",s.call("GET",f"/api/attachments/{derived}",None,T["stranger"])==before)
