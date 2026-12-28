#!/usr/bin/env bash
# Red-capable: exits 1 while an empty reaction type is accepted / breaks export. Needs a FRESH server at $B.
B=${B:-http://127.0.0.1:8081}; J='Content-Type: application/json'
PW=$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')
curl -s -o /dev/null -X POST $B/api/users -H "$J" -d "{\"username\":\"admin\",\"password\":\"$PW\"}"
T=$(curl -s -X POST $B/api/auth/signin -H "$J" -d "{\"passwordCredentials\":{\"username\":\"admin\",\"password\":\"$PW\"}}" | jq -r .accessToken)
A="Authorization: Bearer $T"
M=$(curl -s -X POST $B/api/memos -H "$J" -H "$A" -d '{"content":"hi"}' | jq -r .name)
exp(){ echo "export: $(curl -s -o exp.out -w '%{http_code}' -H "$A" $B/file/users/admin/export) $(head -c 100 exp.out | tr -d '\0' | tr -c '[:print:]' .)"; }
react(){ code=$(curl -s -o r.out -w '%{http_code}' -X POST $B/api/$M/reactions -H "$J" -H "$A" --data-binary @-); echo "$code" > code.out; echo "$1: $code $(head -c 200 r.out)"; }
exp
python3 -I -c 'import json;print(json.dumps({"reaction":{"reactionType":"a"*100000}}))' | react long100k
echo '{"reaction":{"reactionType":"   "}}' | react spaces
exp
echo '{"reaction":{}}' | react omitted
echo '{"reaction":{"reactionType":""}}' | react empty
E=$(cat code.out); N=$(jq -r .name r.out); exp
[ "$N" != null ] && echo "delete: $(curl -s -o /dev/null -w '%{http_code}' -X DELETE -H "$A" $B/api/$N)"; exp
[ "$E" = 400 ]
