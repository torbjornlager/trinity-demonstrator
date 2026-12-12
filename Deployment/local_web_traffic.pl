:- module(local_web_traffic, [
    traffic_event/4,              % +From, +To, +Kind, +Dir
    traffic_observers/1,          % -Names: the observers installed
    loopback_origin/1             % +Origin
]).

/** <module> Traffic between the nodes of a local Prolog Web

Every node of a local Prolog Web (docs/LOCAL_WEB_PLAN.md §10, threads 2
and 3; slice 4) reports the messages it exchanges with other nodes and
with browser pages to its home node, which keeps the latest and lets the
hub page draw them along the network's edges.

A node observes, without changing what happens:

  - what it sends to other nodes: remote spawns, sends, exits, monitors
    and the rest of the actor commands, and rpc requests;
  - what comes back to it over its own connections: replies, output,
    down signals and messages, and rpc answers;
  - what browser pages send it, such as the browser node's remote spawns
    and rpc calls, and what it sends back to them. A browser is known by
    its Origin. The node's own pages talking to it are left out, except
    the browser node in the node's own Studio (/studio?node=swi-wasm): an
    rpc from it is known by its Referer, since a browser sends no Origin
    to its own origin, and its remote actors by their WebSocket
    subprotocol, web-prolog-sync-v1, which the Studio's own terminal on
    the node does not ask for.

The observers are wrappers (library(prolog_wrap)) around the native
node's own predicates for these steps, installed only on the nodes of a
local web. Each wrapper calls the predicate it wraps unchanged; it only
notes an event first or after. A predicate the pinned swi-prolog-node no
longer has is skipped with a warning. Since node-to-node messages are
seen by the node that sends them, and browser requests by the node that
receives them, each event is reported once.

An event is `event(From, To, Kind, Dir)`: From and To are node URLs
(http://localhost:3061) or `browser:` and the page's origin, Kind is the
command or reply (spawn, send, rpc, success, down, …) and Dir is `req` or
`rep`. No goal, term or message content is reported.

Events are collected for a quarter of a second, at most 400 at a time
(the rest only counted), and then reported: on the home node directly to
its launcher, elsewhere by POST to WP_LOCAL_WEB_HUB's /local-web/traffic
with the node's report token, WP_LOCAL_WEB_REPORT_TOKEN, which the
launcher gave it.

The module also lets the pages of this machine read a node's /call
across origins (loopback_origin/1), so that the browser node's rpc
reaches the other local nodes, as the edge proxy allows it for the
public nodes.
*/

:- use_module(library(prolog_wrap)).
:- use_module(library(http/http_wrapper)).
:- use_module(library(http/http_open)).
:- use_module(library(http/json)).
:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module(library(uri)).

:- dynamic
    pending/2,                    % Seq, event(From, To, Kind, Dir, TimeMs)
    dropped/1,
    observer/1,
    queue_origin/2,               % WS Queue, browser Origin
    self_url_cache/1.

max_batch(400).


                /*******************************
                *            EVENTS            *
                *******************************/

%!  traffic_event(+From, +To, +Kind, +Dir) is det.
%
%   Note one event. From and To are node URLs or browser:Origin. A node
%   calling itself (an rpc/2 to its own address) is noted too, with From
%   and To the same: the network draws it as a pulse on the node.
traffic_event(From0, To0, Kind0, Dir) :-
    ignore(catch(traffic_event_(From0, To0, Kind0, Dir), _, true)).

traffic_event_(From0, To0, Kind0, Dir) :-
    endpoint(From0, From),
    endpoint(To0, To),
    text_atom(Kind0, Kind),
    get_time(Now),
    Time is round(Now * 1000),
    max_batch(Max),
    with_mutex(local_web_traffic,
               (   aggregate_all(count, pending(_, _), N), N >= Max
               ->  ( retract(dropped(D0)) -> D is D0 + 1 ; D = 1 ),
                   assertz(dropped(D))
               ;   flag(local_web_traffic_seq, Seq, Seq + 1),
                   assertz(pending(Seq, event(From, To, Kind, Dir, Time)))
               )).

%   A node URL without its path and trailing slash, or browser:Origin.
endpoint(browser(Origin), Endpoint) :- !,
    atom_concat('browser:', Origin, Endpoint).
endpoint(self, Endpoint) :- !,
    self_url(Endpoint).
endpoint(Url, Endpoint) :-
    text_atom(Url, Atom),
    url_origin(Atom, Endpoint).

url_origin(Url, Origin) :-
    (   sub_atom(Url, B, _, _, '://'),
        Start is B + 3,
        (   sub_atom(Url, Slash, 1, _, '/'), Slash >= Start
        ->  sub_atom(Url, 0, Slash, _, Origin0)
        ;   Origin0 = Url
        )
    ->  Origin = Origin0
    ;   Origin = Url
    ).

self_url(Url) :-
    self_url_cache(Url),
    !.
self_url(Url) :-
    (   getenv('WP_PUBLIC_URL', Url0), Url0 \== ''
    ->  true
    ;   (   getenv('WP_PORT', Port), Port \== '' -> true ; Port = '3060' ),
        format(atom(Url0), 'http://localhost:~w', [Port])
    ),
    url_origin(Url0, Url),
    assertz(self_url_cache(Url)).

text_atom(Text, Atom) :-
    (   atom(Text) -> Atom = Text
    ;   string(Text) -> atom_string(Atom, Text)
    ;   compound(Text) -> functor(Text, Atom, _)
    ;   term_to_atom(Text, Atom)
    ).


                /*******************************
                *          OBSERVERS           *
                *******************************/

%!  traffic_observers(-Names) is det.
traffic_observers(Names) :-
    findall(N, observer(N), Names).

%   Only on a node of a local web: WP_LOCAL_WEB_HUB names its home node.
start_observing :-
    (   getenv('WP_LOCAL_WEB_HUB', Hub), Hub \== ''
    ->  observe
    ;   true
    ).

observe :-
    forall(observer_spec(Name, Head, Body),
           install_observer(Name, Head, Body)),
    thread_create(report_loop, _, [alias(local_web_traffic_reporter), detached(true)]).

install_observer(Name, Head, Body) :-
    Head = M:Plain,
    functor(Plain, F, A),
    (   catch(current_predicate(M:F/A), _, fail)
    ->  wrap_predicate(Head, local_web_traffic, Wrapped, call_observed(Body, Wrapped)),
        assertz(observer(Name))
    ;   print_message(warning, format("local web traffic: ~w:~w/~w is missing; ~w is not observed",
                                      [M, F, A, Name]))
    ).

%   The wrapper body: Body is before(Goal) or around(Before, After), and
%   Wrapped the predicate itself, called unchanged.
:- meta_predicate call_observed(+, 0).
call_observed(before(Before), Wrapped) :-
    ignore(catch(Before, _, true)),
    call(Wrapped).
call_observed(around(Before, After), Wrapped) :-
    ignore(catch(Before, _, true)),
    call(Wrapped),
    ignore(catch(After, _, true)).
%   A predicate that calls itself: only the outermost call is noted.
call_observed(outermost(Key, Before), Wrapped) :-
    (   nb_current(Key, true)
    ->  call(Wrapped)
    ;   ignore(catch(Before, _, true)),
        setup_call_cleanup(nb_setval(Key, true), Wrapped, nb_setval(Key, false))
    ).

%   What is observed. Node-to-node traffic, on the node that sends it:
observer_spec(remote_spawn,
              distribution:remote_request_spawn(Node, Command, _),
              before(command_event(self, Node, Command, req))).
observer_spec(remote_send,
              distribution:remote_actor_send(Node, _, _),
              before(traffic_event(self, Node, send, req))).
observer_spec(remote_command,
              distribution:remote_send_command(Node, Command),
              before(other_command_event(Node, Command))).
observer_spec(remote_reply,
              distribution:remote_ws_dispatch(Node, _, Dict),
              before(reply_event(Node, Dict))).
observer_spec(rpc,
              rpc:http_read_answer_(Uri, _, _),
              around(traffic_event(self, Uri, rpc, req),
                     traffic_event(Uri, self, answer, rep))).
%   Browser pages, on the node they talk to:
observer_spec(browser_connection,
              node_ws:ws_handler_open(Request, _),
              before(note_ws_origin(Request))).
observer_spec(browser_command,
              node_ws:ws_dispatch(Dict, Queue, _, _),
              before(browser_command_event(Queue, Dict))).
observer_spec(browser_reply,
              node_ws:ws_relay_message(_, Queue, Message),
              outermost(local_web_relaying, browser_reply_event(Queue, Message))).
observer_spec(browser_call,
              node:node_controller_isobase(Request),
              around(browser_call_event(Request, req), browser_call_event(Request, rep))).
observer_spec(browser_toplevel_call,
              node:node_controller_isotope_call(Request),
              around(browser_call_event(Request, req), browser_call_event(Request, rep))).

command_event(From, To, Command, Dir) :-
    (   is_dict(Command), get_dict(command, Command, Kind)
    ->  true
    ;   Kind = command
    ),
    traffic_event(From, To, Kind, Dir).

%   Sends are noted by remote_send; the other commands here.
other_command_event(Node, Command) :-
    (   is_dict(Command), get_dict(command, Command, Kind), Kind \== send, Kind \== "send"
    ->  traffic_event(self, Node, Kind, req)
    ;   true
    ).

reply_event(Node, Dict) :-
    (   is_dict(Dict), get_dict(type, Dict, Kind)
    ->  traffic_event(Node, self, Kind, rep)
    ;   true
    ).

%   The WebSocket upgrade and the reader loop run in the request's
%   thread: remember the page's Origin there until the connection's
%   first command names its queue.
%   A page of another origin, or the browser node's remote actors from
%   this node's own Studio.
note_ws_origin(Request) :-
    (   memberchk(origin(Origin0), Request),
        atom_string(Origin, Origin0),
        (   other_origin(Origin)
        ->  true
        ;   browser_node_socket(Request)
        )
    ->  nb_setval(local_web_ws_origin, Origin)
    ;   nb_setval(local_web_ws_origin, none)
    ).

browser_node_socket(Request) :-
    memberchk(sec_websocket_protocol(Protocols), Request),
    sub_atom(Protocols, _, _, _, 'web-prolog-sync').

queue_browser(Queue, Origin) :-
    (   queue_origin(Queue, Origin0)
    ->  Origin = Origin0
    ;   nb_current(local_web_ws_origin, Origin0),
        Origin0 \== none,
        forget_closed_queues,
        assertz(queue_origin(Queue, Origin0)),
        Origin = Origin0
    ).

forget_closed_queues :-
    forall(( queue_origin(Q, _),
             \+ catch(node_ws:ws_connection_meta(Q, _), _, fail) ),
           retractall(queue_origin(Q, _))).

browser_command_event(Queue, Dict) :-
    (   queue_browser(Queue, Origin),
        is_dict(Dict), get_dict(command, Dict, Kind)
    ->  traffic_event(browser(Origin), self, Kind, req)
    ;   true
    ).

browser_reply_event(Queue, Message) :-
    (   queue_origin(Queue, Origin)
    ->  traffic_event(self, browser(Origin), Message, rep)
    ;   true
    ).

browser_call_event(Request, Dir) :-
    (   \+ home_node,
        call_browser(Request, Origin)
    ->  (   Dir == req
        ->  traffic_event(browser(Origin), self, call, req)
        ;   traffic_event(self, browser(Origin), answer, rep)
        )
    ;   true
    ).

%   The page a /call comes from, when it is traffic: a page of another
%   origin, or the browser node in this node's own Studio.
call_browser(Request, Origin) :-
    (   memberchk(origin(Origin0), Request)
    ->  atom_string(Origin, Origin0),
        other_origin(Origin)
    ;   memberchk(referer(Referer), Request),
        own_studio_browser_node(Referer, Origin)
    ).

%   The Studio this node serves, running on the browser node.
own_studio_browser_node(Referer, Origin) :-
    uri_components(Referer, uri_components(Scheme, Authority, Path, Search, _)),
    atom(Scheme), atom(Authority), atom(Search),
    Path == '/studio',
    uri_query_components(Search, Query),
    memberchk(node=Node, Query),
    memberchk(Node, ['swi-wasm', 'swi-wasm-2']),
    format(atom(Origin), '~w://~w', [Scheme, Authority]),
    loopback_origin(Origin),
    \+ other_origin(Origin).

%   The home node is the hub: pages that ask it which nodes there are (a
%   launched node's Studio, its Network tab and node menu) are discovery,
%   not traffic between nodes. Its own pages are left out in any case.
home_node :-
    current_predicate(local_web_launcher:traffic_add/3).

%   A page this node did not serve. A node's own pages talking to it
%   (its Studio's terminal, the hub page asking its hub) are not traffic
%   between nodes, and are left out.
other_origin(Origin) :-
    self_url(Self),
    url_port(Self, SelfPort),
    \+ ( loopback_origin(Origin), url_port(Origin, SelfPort) ),
    Origin \== Self.

url_port(Url, Port) :-
    atom_string(Url, S),
    split_string(S, ":", "", Parts),
    last(Parts, PortS),
    number_string(Port, PortS).


                /*******************************
                *          REPORTING           *
                *******************************/

report_loop :-
    repeat,
    sleep(0.25),
    catch(report_pending, E, print_message(warning, E)),
    fail.

report_pending :-
    with_mutex(local_web_traffic,
               ( findall(E, retract(pending(_, E)), Events),
                 ( retract(dropped(Dropped)) -> true ; Dropped = 0 ) )),
    (   Events == [], Dropped == 0
    ->  true
    ;   deliver(Events, Dropped)
    ).

%   On the home node, straight to its launcher; elsewhere, to the hub.
deliver(Events, Dropped) :-
    catch(current_predicate(local_web_launcher:traffic_add/3), _, fail),
    !,
    self_url(Self),
    local_web_launcher:traffic_add(Self, Events, Dropped).
deliver(Events, Dropped) :-
    getenv('WP_LOCAL_WEB_HUB', Hub0), Hub0 \== '',
    getenv('WP_LOCAL_WEB_REPORT_TOKEN', Token), Token \== '',
    !,
    url_origin(Hub0, Hub),
    atom_concat(Hub, '/local-web/traffic', Url),
    maplist(event_json, Events, Json),
    atom_json_dict(Body, _{events:Json, dropped:Dropped}, [width(0)]),
    catch(setup_call_cleanup(
              http_open(Url, In, [ method(post),
                                   post(atom('application/json', Body)),
                                   request_header('X-Local-Web-Report'=Token),
                                   status_code(_), timeout(2) ]),
              true,
              close(In)),
          _, true).
deliver(_, _).

event_json(event(From, To, Kind, Dir, Time),
           _{from:From, to:To, kind:Kind, dir:Dir, t:Time}).


                /*******************************
                *   PAGES OF THIS MACHINE      *
                *******************************/

%   A browser page on this machine may read this node's /call across
%   origins: the browser node's rpc, and the Studios of the other local
%   nodes reading the hub's register. The header is written before the
%   handler's own, as library(http/http_cors) does.
:- http_request_expansion(local_web_cors, 50).

local_web_cors(Request, Request, _Options) :-
    memberchk(method(get), Request),
    memberchk(path(Path), Request),
    % /call, the traffic (a launched node's Studio draws it too), and the
    % node's root, where it serves its shared database (the Studio's
    % Network tab and Open from node read it).
    memberchk(Path, ['/call', '/local-web/traffic', '/']),
    memberchk(origin(Origin), Request),
    loopback_origin(Origin),
    !,
    format("Access-Control-Allow-Origin: ~w~n", [Origin]),
    format("Vary: Origin~n").
local_web_cors(Request, Request, _Options).

%!  loopback_origin(+Origin) is semidet.
loopback_origin(Origin) :-
    atom_string(Origin, S),
    member(Prefix, ["http://localhost:", "http://127.0.0.1:", "http://[::1]:"]),
    string_concat(Prefix, PortS, S),
    number_string(Port, PortS),
    integer(Port),
    !.


%   Last, once everything above is defined.
:- initialization(start_observing, now).
