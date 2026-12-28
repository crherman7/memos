import json,urllib.request,urllib.parse
def req(base,path,body=None,tok=None):
    h={"Content-Type":"application/json"}
    if tok: h["Authorization"]="Bearer "+tok
    r=urllib.request.Request(base+path,data=json.dumps(body).encode() if body is not None else None,headers=h)
    try:
        with urllib.request.urlopen(r) as f: return f.status,json.load(f)
    except urllib.error.HTTPError as e: return e.code,e.read().decode()[:200]
for tag,base in [("cand","http://127.0.0.1:8081"),("base","http://127.0.0.1:8082")]:
    s,a=req(base,"/api/auth/signin",{"passwordCredentials":{"username":"admin","password":"Passw0rd!demo"}})
    tok=a["accessToken"]
    def ls(flt,t=tok):
        s,d=req(base,"/api/memos?pageSize=100&filter="+urllib.parse.quote(flt),tok=t)
        if s!=200: return (s,d)
        return [m["content"].strip() for m in d.get("memos",[])]
    total=len(ls('content.contains("")'))
    print("==",tag,"total",total)
    if tag=="cand":
        for m in ls('content.contains("")'): print(" stored",repr(m))
    for f in ['content.contains("[urgent]")','content.contains("urgent]")','content.contains("Dentist [URGENT] before")','content.contains("[ABC-12]")','content.contains("x <div>")','content.contains("about ~5")',
      'content.contains("urgent")','content.contains("\\\\[urgent\\\\]")','content.startsWith("call the dentist [")','content.endsWith("] before Friday")',
      'content.contains("[%]")','content.contains("[_rgent]")','!content.contains("[urgent]")','content.contains("[urgent]") && content.contains("zzz")','content.matches("\\\\[urgent\\\\]")','content.matches("[a-z]+")']:
        r=ls(f); print(" ",f,"->",len(r), r if len(r)<3 else "")
    print("  anonymous:",ls('content.contains("[urgent]")',None))
