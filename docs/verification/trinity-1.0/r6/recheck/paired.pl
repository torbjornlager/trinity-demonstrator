:- use_module(library(http/websocket)).
:- initialization(main,main).

session(Language, W, Pid) :-
    atom_concat('ws://127.0.0.1:36646/ws?language=', Language, URL),
    http_open_websocket(URL, W, []),
    ws_send(W,json(_{command:toplevel_spawn,options:"[session(true),src_text('literal(\"ab\").')]"})),
    ws_receive(W,M,[format(json)]),
    Pid=M.data.pid.

probe(W, Pid, Check) :-
    string_concat("once((literal(X),term_string(Y,'\"ab\"'),X==Y,",Check,Prefix),
    string_concat(Prefix,"))",Goal),
    ws_send(W,json(_{command:toplevel_call,pid:Pid,goal:Goal,template:"true"})),
    ws_receive(W,M,[format(json)]),
    (M.data.type == "success" -> true ; throw(unexpected(M.data))).

paired :-
    setup_call_cleanup(session(portable,P,A),
      setup_call_cleanup(session(swi,S,B),
        forall(between(1,5,_),(probe(P,A,"X==[a,b]"),probe(S,B,"string(X)"))),
        ws_close(S,1000,done)),
      ws_close(P,1000,done)).

main :- paired, paired, writeln('PASS paired sessions and reconnect').
