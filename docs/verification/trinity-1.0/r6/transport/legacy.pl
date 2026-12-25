:- use_module(library(http/websocket)).
:- use_module(codec).
:- initialization(main,main).

main :-
    setup_call_cleanup(
        http_open_websocket('ws://127.0.0.1:36646/ws',WS,[]),
        check(WS),ws_close(WS,1000,done)).

check(WS) :-
    ws_send(WS,json(_{command:transport_hello,version:1,
                      answer_terms:true,term_codec:swi_text_1})),
    ws_receive(WS,Frame,[format(json)]),
    Welcome=Frame.data,
    Welcome.type=="transport_welcome",Welcome.version=:=1,
    Welcome.answer_terms==true,
    \+ get_dict(term_codec,Welcome,_),
    selected_welcome(Welcome,legacy),
    encode(legacy,row([a,b],ab),_),
    catch((encode(legacy,row("ab"),_),fail),
          error(representation_error(peer_string),_),true),
    writeln('F5 accepted the offer, acknowledged answer_terms only and received no lossy payload.').
