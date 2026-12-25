:- module(echo,[relay/2]).
:- use_module(library(web_prolog/actors),[self/1,spawn/2,send/2,receive/2]).

echo :-
    receive({request(From, Value) -> send(From, reply(Value))}, [timeout(3)]).

relay(Value, Returned) :-
    self(Me),
    spawn(echo, Pid),
    send(Pid,request(Me,Value)),
    receive({reply(Returned) -> true},[timeout(3)]).
