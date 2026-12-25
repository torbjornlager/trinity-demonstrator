:- use_module(library(http/websocket)).
:- use_module(library(http/json)).
:- initialization(main,main).
request(W,D,R) :-
    ws_send(W,json(D)), ws_receive(W,M,[format(json)]), R=M.data.
main :-
    json_read_dict(current_input,Pack),
    http_open_websocket('ws://127.0.0.1:36646/ws', W, []),
    atom_string(S,Pack.source),
    format(string(Opt),"[session(true),src_text(~q)]",[S]),
    request(W,_{command:toplevel_spawn,options:Opt},Spawn),
    ( get_dict(pid,Spawn,Pid) -> true ; throw(Spawn) ),
    forall(member(C,Pack.cases),
      (format(string(G),'once((~s))',[C.goal]),
       request(W,_{command:toplevel_call,pid:Pid,goal:G,template:"true"},R),
       json_write_dict(current_output,_{id:C.id,result:R},[width(0)]),nl,flush_output)),
    ws_close(W,1000,done).
