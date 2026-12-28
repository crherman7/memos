#!/usr/bin/env bash
# Upgrade probe: seed bad rows with the base binary, then check them on the candidate.
H=$1; B=http://127.0.0.1:8181; J='Content-Type: application/json'; D=$(mktemp -d); W=$(mktemp -d)
start(){ $1 --port 8181 --data $D > $H/$2 2>&1 & PID=$!; for i in $(seq 60); do curl -s -o /dev/null $B/healthz && break; sleep 0.5; done; }
stop(){ kill $PID; wait $PID 2>/dev/null; }
PW=$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')
signup(){ curl -s -o /dev/null -X POST $B/api/users -H "$J" -d "{\"username\":\"$1\",\"password\":\"$PW\"}"; curl -s -X POST $B/api/auth/signin -H "$J" -d "{\"passwordCredentials\":{\"username\":\"$1\",\"password\":\"$PW\"}}" | jq -r .accessToken; }
req(){ curl -s -o $W/r -w '%{http_code}' -H "$J" -H "Authorization: Bearer $1" "${@:2}"; }
react(){ echo "$1: $(req $2 -X POST $B/api/$M/reactions --data-binary "$3") $(head -c 160 $W/r)"; }
exp(){ echo "export($1): $(req $T $B/file/users/admin/export)"; cp $W/r $W/e; }
records(){ python3 -I -c "import sys,zipfile,tarfile,io,json
p=sys.argv[1]
if zipfile.is_zipfile(p):
 z=zipfile.ZipFile(p); items=[(n,z.read(n)) for n in z.namelist()]
else:
 t=tarfile.open(p); items=[(m.name,t.extractfile(m).read()) for m in t if m.isfile()]
for n,b in items: print(n, b.decode()[:900])" $W/e; }
echo "== base"; start /tmp/memos-base server-base.log
T=$(signup admin); U=$(signup other)
req $T -X POST $B/api/memos -d '{"content":"hi","visibility":"PUBLIC"}' >/dev/null; M=$(jq -r .name $W/r)
react base-empty-by-other $U '{"reaction":{"reactionType":""}}'
react base-thumbs $U '{"reaction":{"reactionType":"👍"}}'
exp base; stop
echo "== candidate, same data"; start /tmp/memos-cand server-cand.log
exp upgraded; records
echo "rows: $(req $T $B/api/$M/reactions) $(jq -c '[.reactions[].reactionType]' $W/r)"
react omitted $T '{"reaction":{}}'
react empty $T '{"reaction":{"reactionType":""}}'
react spaces $T '{"reaction":{"reactionType":"   "}}'
for n in 256 257 100000; do python3 -I -c "import json;print(json.dumps({'reaction':{'reactionType':'é'*$n}}))" > $W/p; react len$n $T @$W/p | cut -c1-90; done
react flag $T '{"reaction":{"reactionType":"🇯🇵"}}'
react nul $T '{"reaction":{"reactionType":"\u0000"}}'
react zwsp $T '{"reaction":{"reactionType":"\u200b"}}'
echo "unauth-empty: $(curl -s -o $W/r -w '%{http_code}' -X POST $B/api/$M/reactions -H "$J" -d '{"reaction":{"reactionType":""}}')"
echo "connect-empty: $(req $T -X POST $B/memos.api.MemoService/UpsertMemoReaction -d "{\"parent\":\"$M\",\"reaction\":{\"reactionType\":\"\"}}") $(cat $W/r)"
echo "mcp-empty: $(req $T -X POST $B/mcp -H 'Accept: application/json, text/event-stream' -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"memo_upsert_memo_reaction\",\"arguments\":{\"memo\":\"${M#memos/}\",\"body\":{\"reaction\":{\"reactionType\":\"\"}}}}}") $(head -c 300 $W/r)"
echo "rows: $(req $T $B/api/$M/reactions) $(jq -c '[.reactions[].reactionType|.[0:12]]' $W/r)"
exp final; records
stop; grep -E "omitting reaction|reaction requires" $H/server-base.log $H/server-cand.log | cut -c1-220
