import json,base64,urllib.request,urllib.error,io,zipfile
class S:
    def __init__(s,base): s.base=base
    def call(s,method,path,body=None,tok=None,raw=False):
        h={"Content-Type":"application/json"}
        if tok: h["Authorization"]="Bearer "+tok
        r=urllib.request.Request(s.base+path,method=method,headers=h,data=None if body is None else json.dumps(body).encode())
        try:
            with urllib.request.urlopen(r) as resp:
                b=resp.read(); return b if raw else json.loads(b or b"{}")
        except urllib.error.HTTPError as e:
            return {"error":e.code,"body":e.read().decode()[:300]}
    def signup(s,name,admin=None):
        r=s.call("POST","/api/users",{"username":name,"password":"probe-pass-1","role":"USER"},admin); assert "error" not in r,(name,r)
    def signin(s,name):
        return s.call("POST","/api/auth/signin",{"passwordCredentials":{"username":name,"password":"probe-pass-1"}})["accessToken"]
    def imp(s,user,tok,data,validate=False,policy="SKIP"):
        r=s.call("POST",f"/api/users/{user}:importMemos",{"spec":{"totalSize":str(len(data))},"writeOffset":"0","data":base64.b64encode(data).decode(),"finishWrite":True,"validateOnly":validate,"conflictPolicy":policy},tok)
        if "error" in r: return r
        return r.get("plan") or r.get("report")
    def memos(s,user,tok):
        out=[]
        uid=s.call("GET",f"/api/users/{user}",None,tok)["name"]
        for state in ("NORMAL","ARCHIVED"):
            r=s.call("GET",f"/api/memos?pageSize=1000&state={state}&filter="+urllib.parse.quote(f'creator == "{uid}"'),None,tok)
            out+=r.get("memos",[])
        return out
import urllib.parse
def counts(rep): 
    return {k:v for k,v in rep.items() if k in("new","existing","renamed","created","updated","skipped","failed","error","body")}|({"warnings":[w.get("message") for w in rep.get("warnings",[])]} if rep.get("warnings") else {})|({"failures":rep["failures"]} if rep.get("failures") else {})
