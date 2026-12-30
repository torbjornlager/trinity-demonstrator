:- module(browser_activity, []).

% A successful Studio startup is reported by the browser. It is not a
% native session. Accept no arbitrary log fields or Prolog source.
:- use_module(library(http/http_dispatch)).
:- use_module(library(web_prolog/node_runtime_state), [with_node_request_context/2,current_node_port/1]).
:- use_module(library(web_prolog/node_log), [log_event/1]).
:- http_handler(root('browser-node-ready'), ready, [methods([post])]).

:- dynamic reports/3.

ready(Request) :-
    with_node_request_context(Request, report(Request)).

report(Request) :-
    current_node_port(Port),
    (   memberchk(x_trinity_browser('swi-wasm'),Request),
        \+ (memberchk(content_length(N),Request), N > 0),
        \+ memberchk(transfer_encoding(_),Request)
    ->  ( with_mutex(browser_reports, allow_report(Port))
        -> log_event(_{event_type:request, route:browser_node_ready,
                       action:"SWI-WASM loaded", transport:browser,
                       status:success, source:browser})
        ;  true ),
        format('Status: 204~nCache-Control: no-store~n~n')
    ;   format('Status: 400~n~n') ).

% Bound this optional telemetry separately from the query budget.
allow_report(Port) :-
    get_time(Now), Minute is floor(Now/60),
    ( reports(Port,Minute,N) -> N < 60, Next is N+1 ; Next=1 ),
    retractall(reports(Port,_,_)), assertz(reports(Port,Minute,Next)).
