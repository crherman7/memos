import sqlite3,glob,time,uuid,urllib.parse,urllib.request,json
exec(open("api.py").read().split("for tag,base")[0])
for tag,port in [("cand",8081),("base",8082)]:
    base=f"http://127.0.0.1:{port}"
    db=max(glob.glob(f"/tmp/data-{tag}.*/*.db"),key=lambda p:__import__('os').path.getmtime(p))
    c=sqlite3.connect(db,timeout=20); uid=c.execute("select creator_id from memo limit 1").fetchone()[0]
    body=("Some note text with a \\[label\\] and more words. "*20)
    c.executemany("insert into memo(uid,creator_id,content,visibility,payload) values(?,?,?,'PRIVATE','{}')",[(uuid.uuid4().hex,uid,body) for _ in range(20000)]); c.commit()
    s,a=req(base,"/api/auth/signin",{"passwordCredentials":{"username":"admin","password":"Passw0rd!demo"}})
    for f in ['content.contains("zzzz")','content.contains("zzzz") || content.contains("yyyy") || content.contains("wwww")']:
        ts=[]
        for _ in range(5):
            t=time.time(); s,d=req(base,"/api/memos?pageSize=20&filter="+urllib.parse.quote(f),tok=a["accessToken"]); ts.append(time.time()-t)
        print(tag,"20k memos ~1KB",f,"status",s,"median %.3fs"%sorted(ts)[2])
