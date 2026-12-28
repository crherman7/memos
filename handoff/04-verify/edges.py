import sys,json,threading,urllib.parse; sys.path.insert(0,"/tmp/vprobe")
from lib import *
s=S("http://127.0.0.1:8081"); data=open("/tmp/vprobe/alice-cand.zip","rb").read()
T={u:s.signin(u) for u in ("admin","alice","carol","dave","erin","frank","gina","stranger")}
def state(u):
    ms=s.memos(u,T[u]); 
    atts=s.call("GET","/api/attachments?pageSize=1000",None,T[u]).get("attachments",[])
    return ms,atts
def n(u): m,a=state(u); return f"memos={len(m)} attachments={len(a)}"
def imp(u,label,**kw): print(u,label,counts(s.imp(u,T[u],data,**kw)),"->",n(u))
def snap(u): m,a=state(u); return sorted((x["name"],x["content"],x.get("updateTime"),x.get("parent")) for x in m),sorted((x["name"],x["filename"]) for x in a)
def stats(u): r=s.call("GET",f"/api/users/{u}:getStats",None,T[u]); return r.get("totalMemoCount"),r.get("tagCount")
before=snap("alice")
print("carol stats after 2 UI imports",stats("carol"))
imp("alice","own-account plan",validate=True); imp("alice","own-account skip")
print("--- dave: policies")
imp("dave","first"); imp("dave","plan2",validate=True); imp("dave","skip2")
for i in range(3): imp("dave",f"replace{i}",policy="REPLACE")
imp("dave","duplicate",policy="DUPLICATE"); imp("dave","plan-after-dup",validate=True)
print("--- erin: partial")
imp("erin","first")
m,_=state("erin"); by={x["content"]:x for x in m}
for c in ("a comment","memo 0 #work"): print("delete",c,s.call("DELETE","/api/"+by[c]["name"],None,T["erin"]))
imp("erin","plan",validate=True); imp("erin","skip")
m,_=state("erin"); by={x["content"]:x for x in m}
p=by["parent with file"]; print("comment parent ok:",by["a comment"].get("parent")==p["name"])
rel=s.call("GET",f"/api/{p['name']}/relations",None,T["erin"]).get("relations",[])
mine={x["name"] for x in m}
print("relations:",[(r["type"],r["memo"]["name"] in mine,r["relatedMemo"]["name"] in mine, r["relatedMemo"]["name"]==by["memo 0 #work"]["name"]) for r in rel])
print("--- frank: attachment removed from copy, then REPLACE twice")
imp("frank","first")
m,a=state("frank"); by={x["content"]:x for x in m}; p=by["parent with file"]; orig=a[0]["name"]
print("unbind",s.call("PATCH",f"/api/{p['name']}/attachments",{"name":p["name"],"attachments":[]},T["frank"]), n("frank"))
imp("frank","replace1",policy="REPLACE"); imp("frank","replace2",policy="REPLACE")
print("same attachment uid restored:",[x["name"] for x in state("frank")[1]]==[orig])
print("--- gina: two concurrent imports")
out=[]
ts=[threading.Thread(target=lambda:out.append(s.imp("gina",T["gina"],data))) for _ in range(2)]
[t.start() for t in ts]; [t.join() for t in ts]
for r in out: c=counts(r); c["failures"]=len(c.get("failures",[])); print(c, (r.get("failures") or [None])[0])
print("gina",n("gina")); imp("gina","sequential-after",validate=True)
print("--- alice unchanged by others' imports:",snap("alice")==before)
print("--- originals deleted")
m,_=state("alice")
for x in sorted(m,key=lambda x:x.get("parent") is None): s.call("DELETE","/api/"+x["name"],None,T["alice"])
print("alice",n("alice"))
imp("carol","plan",validate=True); imp("carol","skip")
r=s.imp("carol",T["carol"],data,policy="REPLACE"); print("carol replace",counts(r),n("carol"))
print("--- stranger takes the freed source UIDs, carol still recognised")
imp("stranger","first"); imp("stranger","plan2",validate=True)
imp("carol","plan-after-stranger",validate=True)
