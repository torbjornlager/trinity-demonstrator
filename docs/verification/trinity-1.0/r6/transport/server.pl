:- use_module(library(http/json)).
:- use_module(codec).
:- use_module(samples).
:- use_module(echo).
:- use_module(library(http/thread_httpd)).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/websocket)).
:- use_module(library(web_prolog/wire_text),[wire_term_string/2]).
:- http_handler(root(values),http_upgrade_to_websocket(session,[]),[]).
:- initialization(main,main).

main :-
    findall(Id,sample(Id,_),Ids),
    forall(sample(_,V), (encode(swi_text_1,V,T),decode(swi_text_1,T,R),R =@= V)),
    wire_term_string("ab",Text),decode(legacy,Text,[a,b]),
    select_codec(swi_text_1,absent,legacy),
    select_codec(absent,swi_text_1,legacy),
    select_codec(swi_text_1,swi_text_1,swi_text_1),
    encode(legacy,pair(ab,[a,b]),Old),decode(legacy,Old,pair(ab,[a,b])),
    rejected(encode(legacy,box([""]),_),peer_string),
    rejected(encode(swi_text_1,f(),_),portable_term),
    rejected(encode(swi_text_1,'[]',_),portable_term),
    dif(X,a), rejected(encode(swi_text_1,X,_),attributed_variable),
    Y=f(Y), rejected(encode(swi_text_1,Y,_),cyclic_term),
    \+ decode(swi_text_1,"a. b",_),
    term_string([a,b],Text,[double_quotes(chars)]),
    term_string("ab",Text,[double_quotes(string)]),
    http_server(http_dispatch,[port('127.0.0.1':Port),workers(2)]),
    json_write_dict(current_output,_{port:Port,ids:Ids},[width(0)]),nl,flush_output,
    read_line_to_string(user_input,_),http_stop_server(Port,[]).

rejected(Goal,Reason) :-
    catch((call(Goal),fail),error(representation_error(Reason),_),true).

session(WS) :-
    ws_receive(WS,F,[format(json)]),
    Hello=F.data, Hello.command=="transport_hello", Hello.version=:=1,
    ( get_dict(term_codec,Hello,"swi_text_1") -> Offer=swi_text_1 ; Offer=absent ),
    select_codec(Offer,swi_text_1,Codec),
    ws_send(WS,json(_{type:transport_welcome,version:1,term_codec:Codec})),
    frames(WS,Codec).

frames(WS,Codec) :-
    ws_receive(WS,F,[format(json)]),
    ( F.opcode==close -> true
    ; reply(F.data,Codec,Reply),ws_send(WS,json(Reply)),frames(WS,Codec)
    ).

% Only relay predefined inert test values. Never run received terms.
reply(D,Codec,Reply) :-
    atom_string(Codec,D.term_codec),
    sample(Id,Expected),atom_string(Id,D.id),!,
    decode(Codec,D.term,Value),Value =@= Expected,
    relay(Value,Returned),Returned =@= Expected,
    encode(Codec,Returned,Text),
    Reply=_{id:Id,term_codec:Codec,term:Text}.
reply(_,_,_{error:codec_mismatch}).

:- http_handler(root(test),test_page,[]).
test_page(_) :- format('Content-type: text/html; charset=UTF-8~n~n<!doctype html><title>Codec test</title>').
