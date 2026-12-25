:- module(value_codec,[encode/3,decode/3,select_codec/3,selected_welcome/2]).
:- use_module(library(web_prolog/wire_text),[wire_term_string/2,wire_text_to_term/2,check_portable_wire_term/1]).

% Select once per WebSocket, independent of the current application module.
select_codec(swi_text_1,swi_text_1,swi_text_1) :- !.
select_codec(_,_,legacy).

encode(Codec, Value, Text) :-
    supported(Value),
    codec_accepts(Codec, Value),
    wire_term_string(Value, Text).

codec_accepts(swi_text_1,_).
codec_accepts(legacy,Value) :-
    ( sub_term(V,Value),string(V)
    -> throw(error(representation_error(peer_string),_))
    ; true ).

decode(legacy, Text, Value) :-
    wire_text_to_term(Text, Value).
decode(swi_text_1, Text, Value) :-
    string(Text),
    string_concat(Text,"\n.",Source),
    setup_call_cleanup(open_string(Source,In),
        (read_term(In,V,[double_quotes(string),character_escapes(true),module(value_codec)]),
         at_end_of_stream(In)),close(In)),
    supported(V),
    Value=V.

supported(Value) :-
    ( acyclic_term(Value) -> true ; throw(error(representation_error(cyclic_term),_)) ),
    ( term_attvars(Value,[]) -> true ; throw(error(representation_error(attributed_variable),_)) ),
    check_portable_wire_term(Value).

% Called by a peer that offered swi_text_1. The welcome has JSON strings.
selected_welcome(Welcome,Codec) :-
    ( get_dict(term_codec,Welcome,"swi_text_1") -> Accepted=swi_text_1 ; Accepted=absent ),
    select_codec(swi_text_1,Accepted,Codec).
