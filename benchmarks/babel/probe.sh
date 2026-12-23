set -eu
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
for f in actors pc registry together; do
    docker run --rm --entrypoint cat trinity-babel-together:6 "/party/$f.pl" > "$d/$f.pl"
done
case "${1:-baseline}" in
    outside) patch -s -d "$d" -p3 < outside-receive.patch ;;
    dispatch) python3 dispatch.py "$d" ;;
    baseline) ;;
    *) exit 1 ;;
esac
cp trace.pl "$d"
sed -i '' '/^group(Players,Trip,Audio) :-/a\
    probe(group),
/^exchange(Socket,PC) :-/a\
    probe(socket),
' "$d/together.pl"
sed -i '' '/^pc(Group,Seat,Client,State,Pending) :-/a\
    probe(pc),
' "$d/pc.pl"
echo ':- include(trace).' >> "$d/together.pl"
printf 'FROM trinity-babel-together:6\nCOPY *.pl ./\n' | docker build -q -t babel-trace -f - "$d"
id=$(docker run -d -p 127.0.0.1::8080 babel-trace)
trap 'docker rm -f "$id"; rm -rf "$d"' EXIT
sleep .5
PORT=$(docker port "$id" 8080/tcp) node -e 'const s=new WebSocket("ws://"+process.env.PORT+"/babel/api/together",{headers:{origin:"https://n4.elfenbenstornet.se"}});s.onopen=()=>s.send("a".repeat(32));let i=0;s.onmessage=()=>{if(i++>202)return s.close();s.send(JSON.stringify({update:{room:101322604,pose:[i/100,0,0,0,0]},command:[]}))}'
docker logs "$id"
