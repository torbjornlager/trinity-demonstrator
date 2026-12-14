:- module(local_web_traffic, [
    traffic_event/4,              % +From, +To, +Kind, +Dir
    traffic_event/5,              % +From, +To, +Kind, +Dir, +Content
    message_summary/2,            % +Content, -Text
    message_summary/3,            % +Content, +Owner, -Text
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

An event is `event(From, To, Kind, Dir, What)`: From and To are node
URLs (http://localhost:3061) or `browser:` and the page's origin, Kind is
the command or reply (spawn, send, rpc, success, down, …), Dir is `req`
or `rep`, and What says what the message carries, in Prolog syntax, at
most 160 characters: `spawn(ping(30,pid@:3061))`, `pid@:3063 ! pong`,
`rpc(X is 6*7)`, `down(pid@:3061,…,true)`; a pid is shortened to the
port of its node. It is '' when there is nothing to say. The traffic is
for this machine's pages only (a request must name a loopback host and
come from a loopback address), which can already run goals on these
nodes (plan §11.9).

Events are collected for a quarter of a second, at most 400 at a time
(the rest only counted), and then reported: on the home node directly to
its launcher, elsewhere by POST to WP_LOCAL_WEB_HUB's /local-web/traffic
with the node's report token, WP_LOCAL_WEB_REPORT_TOKEN, which the
launcher gave it.

**Actors.** Where the node's swi-prolog-node publishes its actors'
events (web_prolog(Event) by library(broadcast), docs/NODE_EVENTS_PROPOSAL.md),
the node listens to them too and reports what its actors do, so that the
sequence diagram can draw a lifeline per actor. Such a report has the
same parts and, besides, `layer: actor`, and fromActor and toActor, the
actors at either end as `Id@Origin` (`"4711@http://localhost:3061"`); an
end that is no actor (a browser page, a node's own machinery) has none
and is the node or the page. Its Kind is one of:

  - spawn: an actor started; What is its goal, and `name` names it by
    that goal's functor (or `toplevel`);
  - send: one actor's message to another, on this node or another; What
    is the message;
  - down: a monitor's down message, from the actor that stopped;
  - exit: an exit signal;
  - exited: an actor stopped (fromActor and toActor are that actor), What
    its reason;
  - registered: an actor got a name (`name`);
  - undelivered: a message to an actor that had gone.

Each is reported once, by the node it happens on: a message is sent by
its sender's node, and the node that delivers it from another node over
the WebSocket does not report it again. Node-level reports made in an
actor's thread (a remote spawn, an rpc) name that actor too.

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

:- use_module(library(broadcast), [listen/3]).

:- dynamic
    pending/2,                    % Seq, event(From, To, Kind, Dir, TimeMs, What, Extra)
    dropped/1,
    observer/1,
    queue_origin/2,               % WS Queue, browser Origin
    io_request_actor/2,           % I/O request id, the actor that wrote
    self_url_cache/1.

max_batch(400).


                /*******************************
                *            EVENTS            *
                *******************************/

%!  traffic_event(+From, +To, +Kind, +Dir) is det.
%!  traffic_event(+From, +To, +Kind, +Dir, +Content) is det.
%
%   Note one event. From and To are node URLs or browser:Origin. A node
%   calling itself (an rpc/2 to its own address) is noted too, with From
%   and To the same: the network draws it as a pulse on the node.
%   Content is what message_summary/2 makes the event's What from.
traffic_event(From0, To0, Kind0, Dir) :-
    traffic_event(From0, To0, Kind0, Dir, none).

traffic_event(From0, To0, Kind0, Dir, Content) :-
    traffic_event(From0, To0, Kind0, Dir, Content, _{}).

%   Actors names the actors at the ends, when the report is not made in
%   the actor's thread: the actor that wrote to a page, and the actor the
%   page's acknowledgement or answer goes to.
traffic_event(From0, To0, Kind0, Dir, Content, Actors) :-
    ignore(catch(traffic_event_(From0, To0, Kind0, Dir, Content, Actors), _, true)).

traffic_event_(From0, To0, Kind0, Dir, Content, Actors) :-
    endpoint(From0, From),
    endpoint(To0, To),
    text_atom(Kind0, Kind),
    (   Dir == req -> Owner = To ; Owner = From ),
    (   catch(message_summary(Content, Owner, What0), _, fail)
    ->  What = What0
    ;   What = ''
    ),
    acting_actor(From0, To0, Extra0),
    put_dict(Actors, Extra0, Extra),
    note_event(From, To, Kind, Dir, What, Extra).

%   A node-level report made in an actor's thread names the actor at this
%   node's end: the actor making an rpc or a remote spawn, and getting the
%   answer.
acting_actor(From, To, Extra) :-
    (   current_actor(Actor)
    ->  (   From == self -> Extra = _{fromActor:Actor}
        ;   To == self -> Extra = _{toActor:Actor}
        ;   Extra = _{}
        )
    ;   Extra = _{}
    ).

current_actor(Actor) :-
    catch(( thread_self(Thread),
            thread_property(Thread, id(Id)),
            actors:thread_pid(Id, Local),
            actors:canonical_pid(Local, Pid) ), _, fail),
    actor_text(Pid, Actor).

%   Note one event: Extra is a dict of the further parts (layer, fromActor,
%   toActor, name), or _{}.
note_event(From, To, Kind, Dir, What, Extra) :-
    % In milliseconds, to the microsecond: the nodes of a local web share this
    % machine's clock, and a message is noted before it is sent and its reply
    % after it arrived, so the times order them as they happened, even
    % within a millisecond, whichever node reports first.
    get_time(Now),
    Time is round(Now * 1000000) / 1000.0,
    max_batch(Max),
    with_mutex(local_web_traffic,
               (   aggregate_all(count, pending(_, _), N), N >= Max
               ->  ( retract(dropped(D0)) -> D is D0 + 1 ; D = 1 ),
                   assertz(dropped(D))
               ;   flag(local_web_traffic_seq, Seq, Seq + 1),
                   assertz(pending(Seq, event(From, To, Kind, Dir, Time, What, Extra)))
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
                *     WHAT A MESSAGE CARRIES   *
                *******************************/

%!  message_summary(+Content, -Text) is semidet.
%!  message_summary(+Content, +Owner, -Text) is semidet.
%
%   What a message carries, as Prolog text of at most 160 characters,
%   from what the observer saw: a command or reply as the wire's JSON
%   dict, a term, an rpc's URI, its answer, or a /call request. Fails
%   when there is nothing to say. Owner is the node whose own actors a
%   bare pid in the message names (the receiver of a command, the sender
%   of a reply), so that the pid is written with that node's port.
message_summary(Content, Text) :-
    message_summary(Content, _, Text).

message_summary(Content, Owner, Text) :-
    summary_term(Content, Owner, Term),
    term_text(Term, Text).

summary_term(send(Pid0, Message), Owner, Pid ! Message) :-
    owned_pid(Owner, Pid0, Pid).
summary_term(command(Dict), Owner, Term) :-
    is_dict(Dict),
    get_dict(command, Dict, Kind0),
    text_atom(Kind0, Kind),
    command_term(Kind, Dict, Owner, Term).
summary_term(reply(Dict), Owner, Term) :-
    is_dict(Dict),
    get_dict(type, Dict, Type0),
    text_atom(Type0, Type),
    findall(V, ( member(K, [pid, reason, data, status]),
                 get_dict(K, Dict, V0), wire_term(V0, V1),
                 ( K == pid -> owned_pid(Owner, V1, V) ; V = V1 ) ), Args),
    Args \== [],
    Term =.. [Type|Args].
summary_term(term(Term0), _, Term) :-
    compound(Term0),
    reply_term(Term0, Term).
summary_term(rpc(Uri), _, Term) :-
    summary_term(rpc(Uri), Term).
summary_term(answer(Answer), _, Answer) :-
    nonvar(Answer).
summary_term(call(Request), _, Term) :-
    summary_term(call(Request), Term).

%   What a node relays to a browser page, said as what it means: the
%   output an actor wrote, the pid a spawn gave.
reply_term(browser_io_request(_, Dict), output(Data)) :-
    is_dict(Dict), get_dict(data, Dict, Data), !.
reply_term(spawn_reply(_, Reply), Reply) :- !.
reply_term(browser_message(Pid, Message), Pid ! Message) :- !.
reply_term(Term, Term).

%   A pid a node knows by its own number is written with the node's port.
owned_pid(Owner, Pid0, Pid) :-
    (   atom(Owner), \+ sub_atom(Owner, 0, _, _, 'browser:'),
        local_pid_id(Pid0),
        url_port(Owner, Port)
    ->  Pid = '$local_web_pid'(Port)
    ;   Pid = Pid0
    ).

local_pid_id(Id) :- integer(Id), !.
local_pid_id(Id) :-
    ( atom(Id) ; string(Id) ),
    atom_codes(Id, Codes), Codes \== [],
    forall(member(C, Codes), code_type(C, digit)).
summary_term(rpc(Uri), rpc(Goal)) :-
    uri_goal(Uri, Goal).
summary_term(call(Request), call(Goal)) :-
    memberchk(search(Search), Request),
    memberchk(goal=Text, Search),
    wire_term(Text, Goal).

command_term(spawn, Dict, _, spawn(Goal)) :- !,
    get_dict(goal, Dict, Text),
    wire_term(Text, Goal).
command_term(send, Dict, Owner, Pid ! Message) :- !,
    get_dict(pid, Dict, PidText), wire_term(PidText, Pid0), owned_pid(Owner, Pid0, Pid),
    get_dict(message, Dict, Text), wire_term(Text, Message).
command_term(Kind, Dict, Owner, Term) :-
    get_dict(pid, Dict, PidText),
    wire_term(PidText, Pid0),
    owned_pid(Owner, Pid0, Pid),
    Term =.. [Kind, Pid].

uri_goal(Uri, Goal) :-
    uri_components(Uri, uri_components(_, _, _, Search, _)),
    atom(Search),
    uri_query_components(Search, Query),
    memberchk(goal=Text, Query),
    wire_term(Text, Goal).

%   Text on the wire is read as a term when it is one, its variables
%   keeping their names; otherwise it is kept as text.
wire_term(Value, Term) :-
    (   ( atom(Value) ; string(Value) ),
        catch(term_string(Term0, Value, [variable_names(Bindings)]), _, fail)
    ->  maplist(name_variable, Bindings),
        Term = Term0
    ;   Term = Value
    ).

%   A name the writer chose is kept; _1, _G12 and the like become A, B, ...
name_variable(Name = Var) :-
    (   sub_atom(Name, 0, 1, _, '_')
    ->  true
    ;   Var = '$VAR'(Name)
    ).

%   Written as Prolog, quoted, a pid as pid@:Port (pid@browser for an
%   actor of the browser node), Pid ! Message with
%   spaces round the !, and cut at 160 characters.
term_text(Term0, Text) :-
    copy_term_nat(Term0, Term1),
    short_pids(Term1, Term),
    findall(S, ( numbervars(Term, 0, _),
                 (   nonvar(Term), Term = (To ! Message)
                 ->  write_summary(To, S1), write_summary(Message, S2),
                     string_concat(S1, " ! ", S12), string_concat(S12, S2, S)
                 ;   write_summary(Term, S)
                 ) ),
            [S0]),
    (   string_length(S0, L), L > 160
    ->  sub_string(S0, 0, 159, _, Head), string_concat(Head, "…", Text)
    ;   Text = S0
    ).

write_summary(Term, S) :-
    with_output_to(string(S),
                   write_term(Term, [quoted(true), numbervars(true), max_depth(12),
                                     spacing(next_argument),
                                     portray_goal(local_web_traffic:portray_pid)])).

portray_pid('$local_web_pid'(browser), _Options) :- !,
    format("pid@browser").
portray_pid('$local_web_pid'(Port), _Options) :-
    format("pid@:~w", [Port]).

short_pids(T, T) :- var(T), !.
short_pids(Id@Node, '$local_web_pid'(Port)) :-
    atomic(Id), atomic(Node),
    sub_atom(Node, _, _, _, '://'),
    url_port(Node, Port), !.
short_pids(Id@localhost, '$local_web_pid'(browser)) :-   % an actor of the browser node
    atomic(Id), !.
short_pids(T0, T) :-
    compound(T0), T0 \= '$VAR'(_), !,
    compound_name_arguments(T0, Name, Args0),
    maplist(short_pids, Args0, Args),
    compound_name_arguments(T, Name, Args).
short_pids(T, T).


                /*******************************
                *            ACTORS            *
                *******************************/

%!  actor_event(+Event) is det.
%
%   A listener for the node's web_prolog(Event): note what an actor did.
%   It runs in the thread of the event and only notes it, as
%   traffic_event/5 does; it never uses the actor primitives.
actor_event(Event) :-
    ignore(catch(actor_event_(Event), _, true)).

actor_event_(spawned(Parent, Pid, Goal, _Options)) :-
    actor_text(Pid, To),
    goal_name(Goal, Name),
    strip_module(Goal, _, Plain),
    (   Name == "toplevel"
    ->  What = "spawn(toplevel)"
    ;   term_text(spawn(Plain), What)
    ),
    actor_end(Parent, From),
    (   Name \== "toplevel",
        goal_arg(Plain, Arg)
    ->  Extra = _{toActor:To, name:Name, arg:Arg}
    ;   Extra = _{toActor:To, name:Name}
    ),
    actor_note(From, pid(Pid), spawn, req, What, Extra).
actor_event_(sent(system, _To, Pid, down(Dead, _Ref, Reason))) :-
    !,
    term_text(down(Reason), What),
    actor_note(pid(Dead), pid(Pid), down, rep, What, _{}).
actor_event_(sent(From0, To, Pid, Message)) :-
    actor_end(From0, From),
    (   actor_text(Pid, _)
    ->  term_text(Message, What),
        actor_note(From, pid(Pid), send, req, What, _{})
    ;   compound(To), To = '@'(Name, Node), atom(Name)
    ->  term_text(Name ! Message, What),
        actor_note(From, node(Node), send, req, What, _{})
    ).
actor_event_(exit_sent(From0, Pid, Reason)) :-
    actor_text(Pid, _),
    actor_end(From0, From),
    term_text(exit(Reason), What),
    actor_note(From, pid(Pid), exit, req, What, _{}).
actor_event_(down(Pid, Reason)) :-
    term_text(Reason, What),
    actor_note(pid(Pid), pid(Pid), exited, rep, What, _{}).
actor_event_(registered(Name, Pid)) :-
    atom_string(Name, NameS),
    actor_note(pid(Pid), pid(Pid), registered, rep, NameS, _{name:NameS}).
actor_event_(undelivered(From0, Pid, Message)) :-
    actor_end(From0, From),
    term_text(Pid ! Message, What),
    actor_note(From, From, undelivered, rep, What, _{}).

%   Who did something: an actor, a browser page whose WebSocket command
%   this thread is dispatching, or this node itself. Nothing for a command
%   from another node: that node reported it, as its actor's.
actor_end(Pid, pid(Pid)) :-
    actor_text(Pid, _),
    !.
actor_end(_, End) :-
    (   nb_current(local_web_dispatch, Dispatch)
    ->  true
    ;   Dispatch = none
    ),
    (   Dispatch = browser(Origin)
    ->  End = browser(Origin)
    ;   Dispatch == peer
    ->  fail
    ;   End = self
    ).

%   Note an actor event between two ends: pid(Pid), node(URL), browser(O)
%   or self.
actor_note(From, To, Kind, Dir, What, Extra0) :-
    end_parts(From, FromEp, fromActor, Extra0, Extra1),
    end_parts(To, ToEp, toActor, Extra1, Extra2),
    put_dict(layer, Extra2, actor, Extra),
    note_event(FromEp, ToEp, Kind, Dir, What, Extra).

end_parts(pid(Pid), Endpoint, Key, Extra0, Extra) :-
    !,
    Pid = '@'(_, Node),
    endpoint(Node, Endpoint),
    actor_text(Pid, Actor),
    put_dict(Key, Extra0, Actor, Extra).
end_parts(node(Node), Endpoint, _, Extra, Extra) :-
    !,
    endpoint(Node, Endpoint).
end_parts(End, Endpoint, _, Extra, Extra) :-
    endpoint(End, Endpoint).

%!  actor_text(+Pid, -Text) is semidet.
%
%   A global pid Id@Node as Id@Origin.
actor_text(Pid, Text) :-
    nonvar(Pid),
    Pid = '@'(Id, Node),
    integer(Id),
    atomic(Node),
    sub_atom(Node, _, _, _, '://'),
    url_origin(Node, Origin),
    format(string(Text), "~w@~w", [Id, Origin]).

%   An actor's name, by its goal: the toplevel (whose goal runs its
%   protocol, ptcp/3), or the goal's functor.
goal_name(Goal, Name) :-
    strip_module(Goal, _, Plain),
    (   callable(Plain)
    ->  functor(Plain, Name0, _),
        (   ( Name0 == ptcp ; sub_atom(Name0, _, _, _, toplevel) )
        ->  Name = "toplevel"
        ;   atom_string(Name0, Name)
        )
    ;   Name = "actor"
    ).

%   The goal's first argument, when it is a short atom, string or number:
%   what may tell actors of the same name apart (philosopher('Kant', ...)).
goal_arg(Goal, Arg) :-
    compound(Goal),
    arg(1, Goal, A),
    (   atom(A) -> A \== []
    ;   string(A) -> true
    ;   number(A)
    ),
    format(string(Arg), "~w", [A]),
    string_length(Arg, Len),
    Len > 0, Len =< 24.

%   Not on the home node: it is the hub, a RELATION node where no page can
%   spawn an actor, and its actors are its own work (its registry, its
%   probes of the nodes, a toplevel for each of the pages' queries about the
%   nodes, several a second). Like the pages' asking it, that is discovery,
%   not traffic, and would soon push the traffic out of the home node's
%   store. (The launcher is loaded before this reporter there.)
observe_actors :-
    (   catch(current_predicate(actors:node_event/1), _, fail),
        \+ home_node
    ->  listen(local_web_traffic, web_prolog(Event), actor_event(Event)),
        assertz(observer(actors))
    ;   true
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
    observe_actors,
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
%   A WebSocket command: noted, and while it is dispatched the actors'
%   events in this thread know whose command it is (actor_end/2).
call_observed(dispatch(Queue, Dict), Wrapped) :-
    ignore(catch(browser_command_event(Queue, Dict), _, true)),
    (   queue_origin(Queue, Origin) -> Dispatch = browser(Origin) ; Dispatch = peer ),
    (   nb_current(local_web_dispatch, Outer) -> true ; Outer = none ),
    setup_call_cleanup(nb_setval(local_web_dispatch, Dispatch),
                       Wrapped,
                       nb_setval(local_web_dispatch, Outer)).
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
              distribution:remote_actor_send(Node, Pid, Message),
              before(traffic_event(self, Node, send, req, send(Pid, Message)))).
observer_spec(remote_command,
              distribution:remote_send_command(Node, Command),
              before(other_command_event(Node, Command))).
observer_spec(remote_reply,
              distribution:remote_ws_dispatch(Node, _, Dict),
              before(reply_event(Node, Dict))).
observer_spec(rpc,
              rpc:http_read_answer_(Uri, _, Answer),
              around(traffic_event(self, Uri, rpc, req, rpc(Uri)),
                     traffic_event(Uri, self, answer, rep, answer(Answer)))).
%   Browser pages, on the node they talk to:
observer_spec(browser_connection,
              node_ws:ws_handler_open(Request, _),
              before(note_ws_origin(Request))).
observer_spec(browser_command,
              node_ws:ws_dispatch(Dict, Queue, _, _),
              dispatch(Queue, Dict)).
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
    traffic_event(From, To, Kind, Dir, command(Command)).

%   Sends are noted by remote_send; the other commands here.
other_command_event(Node, Command) :-
    (   is_dict(Command), get_dict(command, Command, Kind), Kind \== send, Kind \== "send"
    ->  traffic_event(self, Node, Kind, req, command(Command))
    ;   true
    ).

reply_event(Node, Dict) :-
    (   is_dict(Dict), get_dict(type, Dict, Kind)
    ->  traffic_event(Node, self, Kind, rep, reply(Dict))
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
    ->  (   text_atom(Kind, Command),
            command_actor(Command, Dict, Actor)
        ->  Actors = _{toActor:Actor}
        ;   Actors = _{}
        ),
        traffic_event(browser(Origin), self, Kind, req, command(Dict), Actors)
    ;   true
    ).

browser_reply_event(Queue, Message) :-
    (   queue_origin(Queue, Origin)
    ->  reply_kind(Message, Kind),
        (   writing_actor(Message, Actor)
        ->  Actors = _{fromActor:Actor}
        ;   Actors = _{}
        ),
        traffic_event(self, browser(Origin), Kind, rep, term(Message), Actors)
    ;   true
    ).

%   Terminal I/O between an actor and a page is relayed in the page's
%   connection, not in the actor's thread: the actor that wrote or asked
%   is named by the relayed message, and the page's acknowledgement of
%   output goes to the actor whose request it names.
writing_actor(browser_io_request(Ref, Dict), Actor) :-
    is_dict(Dict), get_dict(pid, Dict, Pid),
    pid_actor(Pid, Actor),
    remember_io_request(Ref, Actor).
writing_actor('$input_prompt'(Pid, _, _), Actor) :- pid_actor(Pid, Actor).
writing_actor(output(Pid, _), Actor) :- pid_actor(Pid, Actor).
writing_actor(prompt(Pid, _), Actor) :- pid_actor(Pid, Actor).
writing_actor(prompt(Pid, _, _), Actor) :- pid_actor(Pid, Actor).

command_actor(browser_io_reply, Dict, Actor) :-
    get_dict(request_id, Dict, Ref0),
    text_atom(Ref0, Ref),
    with_mutex(local_web_traffic_io, retract(io_request_actor(Ref, Actor))),
    !.
command_actor(toplevel_respond, Dict, Actor) :-
    get_dict(pid, Dict, Pid),
    pid_actor(Pid, Actor).

%   A page that never acknowledges leaves its requests: keep the latest.
remember_io_request(Ref0, Actor) :-
    text_atom(Ref0, Ref),
    with_mutex(local_web_traffic_io,
               ( assertz(io_request_actor(Ref, Actor)),
                 aggregate_all(count, io_request_actor(_, _), N),
                 (   N > 200
                 ->  once(retract(io_request_actor(_, _)))
                 ;   true
                 ) )).

%   An actor of this node, as the relayed message or the page's command
%   names it: its local number, its text (Id@URL), or a pid term.
pid_actor(Pid0, Actor) :-
    (   integer(Pid0)
    ->  self_url(Self), Pid = '@'(Pid0, Self)
    ;   ( string(Pid0) ; atom(Pid0) )
    ->  atom_string(Pid0, Text),
        (   sub_string(Text, Before, 1, After, "@")
        ->  sub_string(Text, 0, Before, _, IdText),
            sub_string(Text, _, After, 0, NodeText),
            number_string(Id, IdText), atom_string(Node, NodeText),
            Pid = '@'(Id, Node)
        ;   number_string(Id, Text),
            self_url(Self), Pid = '@'(Id, Self)
        )
    ;   catch(actors:canonical_pid(Pid0, Pid), _, fail)
    ->  true
    ;   Pid = Pid0
    ),
    actor_text(Pid, Actor).

%   A spawn's reply is named by what it says, spawned (or the error), as
%   the reply between nodes is.
reply_kind(spawn_reply(_, Reply), Kind) :-
    callable(Reply), !,
    functor(Reply, Kind, _).
reply_kind(Message, Message).

browser_call_event(Request, Dir) :-
    (   \+ home_node,
        call_browser(Request, Origin)
    ->  (   Dir == req
        ->  traffic_event(browser(Origin), self, call, req, call(Request))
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

event_json(event(From, To, Kind, Dir, Time, What, Extra), Json) :-
    put_dict(Extra, _{from:From, to:To, kind:Kind, dir:Dir, t:Time, what:What}, Json).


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
