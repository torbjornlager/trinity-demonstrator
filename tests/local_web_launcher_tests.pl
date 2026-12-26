/*  The local web's launcher (docs/LOCAL_WEB_PLAN.md, slices 2 and 3):
    examples/services/local_web_launcher.pl.

    Units only: the admin routes' checks, a launched node's settings, what
    a request to describe a node may say, the description (reading it,
    editing it as text, what Apply does, and the first start's), whether
    the home node opens the browser, and the traffic the nodes
    report (slice 4). No process is started here;
    tests/wasm/local_web_browser.cjs starts real nodes from the hub page.

    Run (from the repo root, with the environment of tools/test.sh):

      swipl -q -g "consult('tests/local_web_launcher_tests.pl'), \
                   (run -> halt(0) ; halt(1))"
*/

:- ['../load.pl'].

:- use_module(library(plunit)).
:- use_module(library(lists)).
:- use_module(library(filesex)).
:- use_module('../examples/services/discovery_hub.pl').
:- use_module('../examples/services/local_web_launcher.pl').
:- use_module('../Deployment/local_web_traffic.pl', []).

run :-
    run_tests([local_web_admin_checks, local_web_settings, local_web_requests,
               local_web_description, local_web_traffic]).

token('0123456789abcdef0123456789abcdef0123456789abcdef').

admin_request(Request) :-
    token(T),
    Request = [ method(post), host(localhost), port(3060),
                origin('http://localhost:3060'),
                content_type('application/json; charset=UTF-8'),
                x_local_web_token(T) ].

check(Changes, Result) :-
    admin_request(R0),
    foldl(change, Changes, R0, R),
    token(T),
    admin_request_check(R, 3060, T, Result).

change(drop(F), R0, R) :- functor(F, N, 1), functor(G, N, 1), exclude(=(G), R0, R).
change(set(F), R0, [F|R]) :- functor(F, N, 1), functor(G, N, 1), exclude(=(G), R0, R).

:- begin_tests(local_web_admin_checks).

test(a_request_from_the_home_page, R == ok) :-
    check([], R).
test(loopback_addresses_for_the_home_node, Rs == [ok, ok]) :-
    check([set(host('127.0.0.1')), set(origin('http://127.0.0.1:3060'))], R1),
    check([set(host('::1')), set(origin('http://[::1]:3060'))], R2),
    Rs = [R1, R2].
test(not_a_post, R == refused(405, method_not_allowed)) :-
    check([set(method(get))], R).
test(another_host_name, R == refused(403, bad_host)) :-
    check([set(host('evil.example'))], R).
test(another_port, R == refused(403, bad_host)) :-
    check([set(port(80))], R).
test(no_origin, R == refused(403, bad_origin)) :-
    check([drop(origin(_))], R).
test(another_origin, Rs == [refused(403, bad_origin), refused(403, bad_origin), refused(403, bad_origin)]) :-
    findall(R, ( member(O, ['http://evil.example', 'http://localhost:3061', 'https://localhost:3060']),
                 check([set(origin(O))], R) ), Rs).
test(not_json, R == refused(415, not_json)) :-
    check([set(content_type('application/x-www-form-urlencoded'))], R).
test(no_token, R == refused(403, bad_token)) :-
    check([drop(x_local_web_token(_))], R).
test(another_token, R == refused(403, bad_token)) :-
    check([set(x_local_web_token(wrong))], R).

test(the_register_for_the_pages_of_this_machine) :-
    assertion(local_web_traffic:loopback_origin('http://localhost:3061')),
    assertion(local_web_traffic:loopback_origin('http://127.0.0.1:3099')),
    assertion(\+ local_web_traffic:loopback_origin('http://evil.example:3061')),
    assertion(\+ local_web_traffic:loopback_origin('http://localhost.evil.example:3061')),
    assertion(\+ local_web_traffic:loopback_origin('http://localhost')).

:- end_tests(local_web_admin_checks).

:- begin_tests(local_web_settings,
               [ setup(assertz(local_web_launcher:home(3060, 'http://localhost:3060'))),
                 cleanup(retractall(local_web_launcher:home(_, _))) ]).

test(a_launched_node_lets_the_browser_node_in_and_reports_its_traffic) :-
    launch_environment(alpha, [port(3061), profile(actor), description(''), shared_db('')], Env),
    memberchk('WP_WS_ALLOWED_ORIGINS'=OriginsText, Env),
    atomic_list_concat(Origins, ',', OriginsText),
    % The home node's pages, and every node's own Studio in the range.
    assertion(Origins = ['http://localhost:3060', 'http://127.0.0.1:3060'|_]),
    forall(member(O, ['http://localhost:3061', 'http://127.0.0.1:3063', 'http://localhost:3099']),
           assertion(memberchk(O, Origins))),
    assertion(\+ memberchk('http://localhost:3100', Origins)),
    length(Origins, 80),
    memberchk('WP_LOCAL_WEB_REPORT_TOKEN'=Token, Env),
    atom_length(Token, 32),
    launch_environment(alpha, [port(3061), profile(actor), description(''), shared_db('')], Env2),
    assertion(memberchk('WP_LOCAL_WEB_REPORT_TOKEN'=Token, Env2)),
    launch_environment(beta, [port(3062), profile(actor), description(''), shared_db('')], Env3),
    assertion(\+ memberchk('WP_LOCAL_WEB_REPORT_TOKEN'=Token, Env3)).

test(a_launched_node_gets_its_own_settings) :-
    launch_environment(alpha, [port(3061), profile(isotope), description('Family relations'),
                               shared_db('/tmp/alpha.pl')], Env),
    forall(member(K=V, [ 'WP_PORT'=3061, 'WP_PUBLIC_URL'='http://localhost:3061',
                         'WP_PROFILE'=isotope, 'WP_LANGUAGES'=both, 'WP_AUTH'=open, 'WP_ACK_PUBLIC'=yes,
                         'WP_IP_ALLOWLIST'='127.0.0.0/8',
                         'WP_DISCOVERY_HUBS'='http://localhost:3060',
                         'WP_LOCAL_WEB_HUB'='http://localhost:3060',
                         'WP_DESCRIPTION'='Family relations',
                         'WP_SHARED_DB_FILE'='/tmp/alpha.pl' ]),
           assertion(memberchk(K=V, Env))).

test(none_of_the_home_nodes_settings) :-
    launch_environment(alpha, [port(3061), profile(actor), description(''), shared_db('')], Env),
    forall(member(K, ['WP_DISCOVERY_HUB', 'WP_DISCOVERY_ADMIT', 'WP_DISCOVERY_SEED_FILE',
                      'WP_CONFIG', 'WP_TOKENS_FILE', 'WP_OWNER', 'WP_CHECK', 'WP_SANDBOX']),
           assertion(memberchk(K='', Env))),
    pairs_keys_values_eq(Env, Keys),
    msort(Keys, Sorted), sort(Keys, Unique),
    assertion(Sorted == Unique).

pairs_keys_values_eq(Env, Keys) :- findall(K, member(K=_, Env), Keys).

:- end_tests(local_web_settings).

requests_setup :-
    tmp_file(lw, Dir),
    make_directory_path(Dir),
    setenv('WP_LOCAL_WEB_DIR', Dir),
    setenv('WP_LOCAL_WEB_PORTS', '3061-3099'),
    directory_file_path(Dir, 'db.pl', Db),
    setup_call_cleanup(open(Db, write, Out), format(Out, "p(1).~n", []), close(Out)),
    directory_file_path(Dir, 'notes.txt', Txt),
    setup_call_cleanup(open(Txt, write, Out2), format(Out2, "x~n", []), close(Out2)),
    assertz(local_web_launcher:local_node(alpha, [port(3061), profile(actor), description(''), shared_db('')])).

requests_cleanup :-
    retractall(local_web_launcher:local_node(_, _)),
    getenv('WP_LOCAL_WEB_DIR', Dir),
    catch(delete_directory_and_contents(Dir), _, true),
    unsetenv('WP_LOCAL_WEB_DIR'),
    unsetenv('WP_LOCAL_WEB_PORTS').

:- begin_tests(local_web_requests,
               [ setup(requests_setup), cleanup(requests_cleanup) ]).

test(names, Rs == [ok-beta, ok-node1, refused(name_taken), refused(bad_name),
                   refused(bad_name), refused(bad_name), refused(bad_name)]) :-
    findall(R, ( member(Req, [_{name:"beta"}, _{}, _{name:"alpha"}, _{name:"Alpha"},
                              _{name:"n12"}, _{name:"a b"}, _{name:"1st"}]),
                 local_web_launcher:request_name(Req, Name, R0),
                 ( R0 == ok -> R = ok-Name ; R = R0 ) ), Rs).

test(ports, Rs == [refused(port_out_of_range), refused(port_taken), refused(bad_port)]) :-
    findall(R, ( member(Req, [_{port:3050}, _{port:3061}, _{port:"x"}]),
                 local_web_launcher:request_port(Req, _, R) ), Rs).

test(a_free_port_by_default) :-
    local_web_launcher:request_port(_{}, P, ok),
    assertion(between(3062, 3099, P)).

test(profiles, Rs == [ok-actor, ok-isotope, refused(bad_profile), refused(bad_profile)]) :-
    findall(R, ( member(Req, [_{}, _{profile:"ISOTOPE"}, _{profile:"relation"}, _{profile:"workbench"}]),
                 local_web_launcher:request_profile(Req, P, R0),
                 ( R0 == ok -> R = ok-P ; R = R0 ) ), Rs).

test(descriptions, Rs == [ok, refused(bad_description), refused(bad_description)]) :-
    length(Long, 161), maplist(=(0'x), Long), string_codes(LongS, Long),
    findall(R, ( member(Req, [_{description:"Family relations"}, _{description:LongS},
                              _{description:"two\nlines"}]),
                 local_web_launcher:request_description(Req, _, R) ), Rs).

test(shared_databases, Rs == [ok, ok, refused(no_such_file), refused(shared_db_not_prolog)]) :-
    getenv('WP_LOCAL_WEB_DIR', Dir),
    directory_file_path(Dir, 'db.pl', Abs),
    findall(R, ( member(Req, [_{shared_db:"db.pl"}, _{shared_db:Abs}, _{shared_db:"nope.pl"},
                              _{shared_db:"notes.txt"}]),
                 local_web_launcher:request_shared_db(Req, _, R) ), Rs).

test(the_folder_holds_a_private_token) :-
    local_web_admin_token(T1),
    retractall(local_web_launcher:admin_token_cache(_)),
    local_web_admin_token(T2),
    assertion(T1 == T2),
    atom_length(T1, L),
    assertion(L >= 32),
    local_web_folder(Dir),
    directory_file_path(Dir, 'admin-token', File),
    assertion(exists_file(File)),
    retractall(local_web_launcher:admin_token_cache(_)).

:- end_tests(local_web_requests).

:- begin_tests(local_web_description,
               [ setup(requests_setup), cleanup(requests_cleanup) ]).

description_text("\c
% My local web
local_node(alpha, [port(3061), profile(isotope),
                   description(\"Family relations\")]).   % the first

% beta has a database
local_node(beta, [port(3062), shared_db('db.pl')]).
").

test(a_description_with_comments) :-
    description_text(Text),
    parse_description(Text, Nodes, Errors),
    assertion(Errors == []),
    getenv('WP_LOCAL_WEB_DIR', Dir),
    directory_file_path(Dir, 'db.pl', Db),
    assertion(Nodes = [ node(alpha, [port(3061), profile(isotope), description('Family relations'), shared_db('')], _, _),
                        node(beta, [port(3062), profile(actor), description(''), shared_db(Db)], _, _) ]).

test(each_fact_with_its_errors, Reasons == [bad_name, port_out_of_range, name_taken, port_taken,
                                            unknown_option, bad_profile, missing_port,
                                            not_a_local_node, no_such_file]) :-
    Text = "local_node('Alpha', [port(3061)]).
local_node(a, [port(80)]).
local_node(b, [port(3063)]).
local_node(b, [port(3064)]).
local_node(c, [port(3063)]).
local_node(d, [port(3065), color(red)]).
local_node(e, [port(3066), profile(relation)]).
local_node(f, []).
hello.
local_node(g, [port(3067), shared_db('nope.pl')]).
",
    parse_description(Text, Nodes, Errors),
    findall(R, member(error(_, R, _), Errors), Reasons),
    assertion(Nodes = [node(b, _, _, _)]),
    assertion(Errors = [error(1, _, _)|_]).

test(a_syntax_error_stops_reading) :-
    parse_description("local_node(a, [port(3061)]).\nlocal_node(b, [port(\n", Nodes, Errors),
    assertion(Nodes = [node(a, _, _, _)]),
    assertion(Errors = [error(_, syntax_error, _)]).

test(adding_and_removing_keeps_the_rest_as_written) :-
    description_text(Text0),
    local_web_launcher:format_node(gamma, [port(3063), profile(actor), description('A "quoted" one'),
                                           shared_db('')], Fact),
    local_web_launcher:append_fact(Text0, Fact, Text1),
    parse_description(Text1, Nodes1, []),
    assertion(Nodes1 = [_, _, node(gamma, [port(3063), profile(actor), description('A "quoted" one'), shared_db('')], _, _)]),
    local_web_launcher:replace_fact(Text1, alpha, "", Text2),
    assertion(sub_string(Text2, 0, _, _, "% My local web\n\n% beta has a database\n")),
    parse_description(Text2, Nodes2, []),
    findall(N, member(node(N, _, _, _), Nodes2), Names),
    assertion(Names == [beta, gamma]).

test(a_shared_db_in_the_folder_is_written_relative_to_it) :-
    getenv('WP_LOCAL_WEB_DIR', Dir),
    directory_file_path(Dir, 'db.pl', Db),
    local_web_launcher:format_node(beta, [port(3062), profile(actor), description(''), shared_db(Db)], Fact),
    assertion(Fact == "local_node(beta, [port(3062), profile(actor), shared_db('db.pl')]).\n").

test(what_apply_does, Plan == [stop(old), start(new), restart(changed)]) :-
    A = [port(3061), profile(actor), description(''), shared_db('')],
    B = [port(3062), profile(actor), description(''), shared_db('')],
    C = [port(3063), profile(isotope), description(''), shared_db('')],
    apply_plan([same-A, new-B, changed-C], [same-A, old-B, changed-A], Plan).

test(a_description_with_errors_is_not_saved) :-
    description_file(File),
    ( exists_file(File) -> delete_file(File) ; true ),
    local_web_launcher:load_description(Errors0),
    assertion(Errors0 == []),
    assertion(exists_file(File)),
    save_description("local_node(a, [port(1)]).\n", Answer),
    assertion(Answer = refused(invalid_description, [error(1, port_out_of_range, _)])),
    read_file_to_string(File, Kept, []),
    assertion(sub_string(Kept, 0, _, _, "% The local Prolog Web")).

test(the_first_start_describes_two_nodes) :-
    description_file(File),
    ( exists_file(File) -> delete_file(File) ; true ),
    local_web_launcher:first_start(File, First),
    assertion(First == true),
    read_file_to_string(File, Text, []),
    local_web_launcher:parse_description(Text, Nodes, Errors),
    assertion(Errors == []),
    findall(Name-Profile, ( member(node(Name, Options, _, _), Nodes),
                            memberchk(profile(Profile), Options) ), Described),
    assertion(Described == [alpha-actor, beta-actor]),
    local_web_launcher:first_start(File, Again),
    assertion(Again == false),
    read_file_to_string(File, Kept, []),
    assertion(Kept == Text),
    delete_file(File).

test(the_browser_opens_when_asked) :-
    call_cleanup(( setenv('WP_LOCAL_WEB_OPEN', yes),
                   assertion(local_web_launcher:open_browser),
                   setenv('WP_LOCAL_WEB_OPEN', 'No'),
                   assertion(\+ local_web_launcher:open_browser) ),
                 unsetenv('WP_LOCAL_WEB_OPEN')).

:- end_tests(local_web_description).

:- begin_tests(local_web_traffic,
               [ setup(( retractall(local_web_launcher:traffic(_, _)),
                         flag(local_web_traffic_store, _, 0),
                         setenv('WP_PUBLIC_URL', 'http://localhost:3061/') )),
                 cleanup(( retractall(local_web_launcher:traffic(_, _)),
                           retractall(local_web_traffic:self_url_cache(_)),
                           unsetenv('WP_PUBLIC_URL') )) ]).

test(endpoints, Es == ['http://localhost:3062', 'http://localhost:3062', 'browser:http://localhost:3060', 'http://localhost:3061']) :-
    retractall(local_web_traffic:self_url_cache(_)),
    findall(E, ( member(X, ['http://localhost:3062/call?goal=x', "http://localhost:3062", browser('http://localhost:3060'), self]),
                 local_web_traffic:endpoint(X, E) ), Es).

test(a_nodes_own_pages_are_not_traffic) :-
    retractall(local_web_traffic:self_url_cache(_)),
    assertion(\+ local_web_traffic:other_origin('http://localhost:3061')),
    assertion(\+ local_web_traffic:other_origin('http://127.0.0.1:3061')),
    assertion(local_web_traffic:other_origin('http://localhost:3060')),
    assertion(local_web_traffic:other_origin('http://localhost:30610')).

%   The browser node in a node's own Studio talks to the node from the
%   node's own origin: an rpc is known by its Referer, a remote actor by
%   its WebSocket subprotocol. The Studio's own terminal on the node is not.
test(the_browser_node_in_a_nodes_own_studio_is_traffic) :-
    retractall(local_web_traffic:self_url_cache(_)),
    Own = 'http://localhost:3061',
    assertion(local_web_traffic:call_browser([referer('http://localhost:3061/studio?node=swi-wasm')], Own)),
    assertion(local_web_traffic:call_browser([origin("http://localhost:3060")], 'http://localhost:3060')),
    assertion(\+ local_web_traffic:call_browser([referer('http://localhost:3061/studio')], _)),
    assertion(\+ local_web_traffic:call_browser([referer('http://localhost:3061/?node=swi-wasm')], _)),
    assertion(\+ local_web_traffic:call_browser([referer('http://localhost:3062/studio?node=swi-wasm')], _)),
    assertion(\+ local_web_traffic:call_browser([origin("http://localhost:3061")], _)),
    local_web_traffic:note_ws_origin([origin("http://localhost:3061"), sec_websocket_protocol('web-prolog-sync-v1')]),
    assertion(nb_getval(local_web_ws_origin, Own)),
    local_web_traffic:note_ws_origin([origin("http://localhost:3061")]),
    assertion(nb_getval(local_web_ws_origin, none)),
    local_web_traffic:note_ws_origin([origin("http://localhost:3060")]),
    assertion(nb_getval(local_web_ws_origin, 'http://localhost:3060')).

%   A node calling itself is noted too: the network draws it as a pulse.
test(events_are_noted_once_per_message) :-
    retractall(local_web_traffic:pending(_, _)),
    local_web_traffic:traffic_event(self, 'http://localhost:3062/call?x', rpc, req),
    local_web_traffic:traffic_event(self, 'http://localhost:3061/call?x', rpc, req),
    findall(F-T-K-D, local_web_traffic:pending(_, event(F, T, K, D, _, _, _)), Es),
    retractall(local_web_traffic:pending(_, _)),
    assertion(Es == ['http://localhost:3061'-'http://localhost:3062'-rpc-req,
                     'http://localhost:3061'-'http://localhost:3061'-rpc-req]).

test(event_times_are_milliseconds_to_the_microsecond) :-
    retractall(local_web_traffic:pending(_, _)),
    get_time(T0),
    local_web_traffic:traffic_event(self, 'http://localhost:3062/call?x', rpc, req),
    local_web_traffic:traffic_event(self, 'http://localhost:3062/call?x', rpc, req),
    findall(T, local_web_traffic:pending(_, event(_, _, _, _, T, _, _)), [T1, T2]),
    retractall(local_web_traffic:pending(_, _)),
    assertion(float(T1)),
    assertion(abs(T1 - T0 * 1000) < 1000),
    assertion(T1 < T2),
    assertion(T2 - T1 < 1000).

test(an_actor_event_keeps_its_actors) :-
    A = "5@http://localhost:3061", B = "7@http://localhost:3062",
    Json = _{from:"http://localhost:3061", to:"http://localhost:3062", kind:"send", dir:"req", t:1,
             what:"ping", layer:"actor", fromActor:A, toActor:B},
    assertion(local_web_launcher:valid_event(Json)),
    assertion(\+ local_web_launcher:valid_event(Json.put(layer, "other"))),
    assertion(\+ local_web_launcher:valid_event(Json.put(fromActor, 5))),
    length(Codes, 201), maplist(=(0'x), Codes), string_codes(Long, Codes),
    assertion(\+ local_web_launcher:valid_event(Json.put(name, Long))),
    assertion(\+ local_web_launcher:valid_event(Json.put(arg, 3))),
    local_web_launcher:json_event(Json.put(_{name:"ping", arg:"3"}), event(F, T, K, D, Time, What, Extra)),
    assertion(F-T-K-D-Time-What == 'http://localhost:3061'-'http://localhost:3062'-send-req-1-ping),
    assertion(Extra.fromActor == A), assertion(Extra.toActor == B),
    assertion(Extra.layer == "actor"), assertion(Extra.name == "ping"), assertion(Extra.arg == "3"),
    flag(local_web_traffic_store, Before, Before),
    traffic_add(beta, [event(F, T, K, D, Time, What, Extra)], 0),
    traffic_since(Before, Last, [Stored]),
    % The store as it was, for the tests that count on it.
    retractall(local_web_launcher:traffic(Last, _)),
    flag(local_web_traffic_store, _, Before),
    assertion(Stored.fromActor == A), assertion(Stored.source == beta).

test(the_home_node_keeps_the_latest) :-
    numlist(1, 2005, Ns),
    findall(event('http://localhost:3061', 'http://localhost:3062', send, req, N), member(N, Ns), Events),
    traffic_add(alpha, Events, 3),
    traffic_since(0, Last, Kept),
    assertion(Last == 2005),
    length(Kept, Len),
    assertion(Len == 2000),
    traffic_since(2003, _, [E1, E2]),
    assertion(E1.seq == 2004), assertion(E2.t == 2005), assertion(E2.source == alpha).

test(a_report_is_checked) :-
    assertion(local_web_launcher:valid_event(_{from:"a", to:"b", kind:"send", dir:"req", t:1})),
    assertion(local_web_launcher:valid_event(_{from:"a", to:"b", kind:"send", dir:"req", t:1797186893109.123})),
    assertion(\+ local_web_launcher:valid_event(_{from:"a", to:"b", kind:"send", dir:"req", t:"1"})),
    assertion(\+ local_web_launcher:valid_event(_{from:"a", to:"b", kind:"send", dir:"sideways", t:1})),
    assertion(\+ local_web_launcher:valid_event(_{from:"a", to:"b", kind:"send", dir:"req"})),
    assertion(\+ local_web_launcher:valid_event(_{from:1, to:"b", kind:"send", dir:"req", t:1})),
    local_web_launcher:json_event(_{from:"a", to:"b", kind:"send", dir:"req", t:7}, E),
    assertion(E =@= event(a, b, send, req, 7, '', _{})),
    local_web_launcher:json_event(_{from:"a", to:"b", kind:"send", dir:"req", t:7, what:"pid@:3062 ! pong"}, E2),
    assertion(E2 =@= event(a, b, send, req, 7, 'pid@:3062 ! pong', _{})),
    length(Codes, 201), maplist(=(0'x), Codes), string_codes(Long, Codes),
    assertion(\+ local_web_launcher:valid_event(_{from:"a", to:"b", kind:"send", dir:"req", t:1, what:Long})),
    assertion(\+ local_web_launcher:valid_event(_{from:"a", to:"b", kind:"send", dir:"req", t:1, what:7})).

%   The node's actor events (web_prolog(Event)), as the reporter notes them.
actor_noted(Event, Noted) :-
    retractall(local_web_traffic:pending(_, _)),
    local_web_traffic:actor_event(Event),
    findall(event(F, T, K, D, W, X),
            local_web_traffic:pending(_, event(F, T, K, D, _, W, X)), Noted),
    retractall(local_web_traffic:pending(_, _)).

test(what_actors_do) :-
    P61 = 5@'http://localhost:3061', P62 = 7@'http://localhost:3062',
    A61 = "5@http://localhost:3061", A62 = "7@http://localhost:3062",
    N61 = 'http://localhost:3061', N62 = 'http://localhost:3062',
    actor_noted(spawned(P61, P62, user:ping(3, P61), [monitor(true)]), [S]),
    assertion(S = event(N61, N62, spawn, req, "spawn(ping(3, pid@:3061))", _)),
    S = event(_, _, _, _, _, SX),
    assertion(SX.layer == actor), assertion(SX.fromActor == A61),
    assertion(SX.toActor == A62), assertion(SX.name == "ping"), assertion(SX.arg == "3"),
    % The goal's first argument, when it is a short atom, string or number.
    actor_noted(spawned(P61, P62, user:philosopher('Kant', {1, 2}, 20), []), [Ph]),
    Ph = event(_, _, _, _, _, PhX), assertion(PhX.arg == "Kant"),
    actor_noted(spawned(P61, P62, user:worker([1, 2]), []), [Wk]),
    Wk = event(_, _, _, _, _, WkX), assertion(\+ get_dict(arg, WkX, _)),
    actor_noted(sent(P61, P62, P62, pong(P61)), [M]),
    assertion(M = event(N61, N62, send, req, "pong(pid@:3061)", _{layer:actor, fromActor:A61, toActor:A62})),
    actor_noted(sent(system, P61, P61, down(P62, ref, normal)), [Dn]),
    assertion(Dn = event(N62, N61, down, rep, "down(normal)", _{layer:actor, fromActor:A62, toActor:A61})),
    actor_noted(exit_sent(P61, P62, kill), [X]),
    assertion(X = event(N61, N62, exit, req, "exit(kill)", _)),
    actor_noted(down(P62, kill), [E]),
    assertion(E = event(N62, N62, exited, rep, "kill", _{layer:actor, fromActor:A62, toActor:A62})),
    actor_noted(registered(echo, P62), [R]),
    assertion(R = event(N62, N62, registered, rep, "echo", _{layer:actor, fromActor:A62, toActor:A62, name:"echo"})),
    actor_noted(sent(P61, svc@N62, unknown, hi), [Svc]),
    assertion(Svc = event(N61, N62, send, req, "svc ! hi", _{layer:actor, fromActor:A61})),
    actor_noted(undelivered(P61, P62, late), [U]),
    assertion(U = event(N61, N61, undelivered, rep, "pid@:3062 ! late", _)),
    % What goes to no actor (a terminal, a queue) is no actor event.
    actor_noted(sent(P61, '$browser_io'(q), '$browser_io'(q), output(x)), []),
    actor_noted(spawned(none, P62, toplevel_actors:ptcp(P61, q, opts), []), [T]),
    assertion(T = event(_, N62, spawn, req, "spawn(toplevel)", _)),
    T = event(_, _, _, _, _, TX),
    assertion(TX.name == "toplevel").

%   A message from no actor: from the browser page whose WebSocket command
%   is being dispatched, from this node, or, when another node's command is
%   dispatched, not at all, since that node reported it as its actor's.
test(messages_from_no_actor) :-
    P62 = 7@'http://localhost:3062',
    setup_call_cleanup(nb_setval(local_web_dispatch, browser('http://localhost:3060')),
                       actor_noted(sent(none, P62, P62, hi), [B]),
                       nb_setval(local_web_dispatch, none)),
    assertion(B = event('browser:http://localhost:3060', 'http://localhost:3062', send, req, "hi", _)),
    setup_call_cleanup(nb_setval(local_web_dispatch, peer),
                       actor_noted(sent(none, P62, P62, hi), Peer),
                       nb_setval(local_web_dispatch, none)),
    assertion(Peer == []),
    local_web_traffic:self_url(Self),
    actor_noted(sent(none, P62, P62, hi), [S]),
    assertion(S = event(Self, 'http://localhost:3062', send, req, "hi", _)).

%   What a message carries, as the sequence diagram's tooltip shows it:
%   Prolog text, a pid shortened to its node's port, cut at 160 characters.
test(what_a_message_carries) :-
    Summary = local_web_traffic:message_summary,
    P97 = '5'@'http://localhost:3097', P98 = '17'@'http://localhost:3098',
    forall(member(Content-Text,
                  [ send(P98, ping(P97)) - "pid@:3098 ! ping(pid@:3097)",
                    command(_{command:"spawn", goal:"ping(30,'5'@'http://localhost:3097')"}) - "spawn(ping(30, pid@:3097))",
                    command(_{command:"send", pid:"'17'@'http://localhost:3098'", message:"finished"}) - "pid@:3098 ! finished",
                    command(_{command:"monitor", pid:"'5'@'http://localhost:3097'"}) - "monitor(pid@:3097)",
                    reply(_{type:"down", pid:"'5'@'http://localhost:3097'", reason:"true"}) - "down(pid@:3097, true)",
                    term(down(P97, r1, true)) - "down(pid@:3097, r1, true)",
                    rpc('http://localhost:3097/call?goal=X%20is%206*7&format=prolog') - "rpc(X is 6*7)",
                    answer(success([42])) - "success([42])",
                    call([search([goal='p(X, X)'])]) - "call(p(X, X))",
                    answer(success([_ = 1])) - "success([A=1])" ]),
           ( call(Summary, Content, Got) -> assertion(Got == Text) ; assertion(Content == summarised) )),
    % A pid a node knows by its own number: the receiver's for a command, the sender's for a reply.
    Owned = local_web_traffic:message_summary,
    assertion(call(Owned, send(9676621560, pong), 'http://localhost:3097', "pid@:3097 ! pong")),
    assertion(call(Owned, command(_{command:"monitor", pid:"96"}), 'http://localhost:3097', "monitor(pid@:3097)")),
    assertion(call(Owned, command(_{command:"monitor", pid:"96"}), 'browser:http://localhost:3060', "monitor(96)")),
    assertion(call(Owned, reply(_{type:"down", pid:96, reason:"true"}), 'http://localhost:3098', "down(pid@:3098, true)")),
    % What a node relays to a browser page, said as what it means.
    assertion(call(Summary, term(browser_io_request(h, json{data:"Pong received ping.", pid:96})), "output(\"Pong received ping.\")")),
    assertion(call(Summary, term(spawn_reply("22", spawned(P97))), "spawned(pid@:3097)")),
    assertion(call(Summary, term(browser_message('29'@localhost, pong)), "pid@browser ! pong")),
    assertion(local_web_traffic:reply_kind(spawn_reply("22", spawned(P97)), spawned)),
    assertion(local_web_traffic:reply_kind(down(P97, r, true), down(P97, r, true))),
    assertion(call(Summary, call([search([goal='_1 is 6*7, _G2 = _1'])]), "call((A is 6*7, B=A))")),
    assertion(\+ call(Summary, command(_{command:"transport_hello"}), _)),
    assertion(\+ call(Summary, term(pong), _)),
    assertion(\+ call(Summary, none, _)),
    length(L, 300), maplist(=(0'a), L), string_codes(S, L),
    call(Summary, term(f(S)), Cut),
    assertion(string_length(Cut, 160)),
    assertion(sub_string(Cut, _, 1, 0, "…")).

test(only_this_machine_reads_the_traffic) :-
    assertion(local_web_launcher:loopback_request([host(localhost), peer(ip(127,0,0,1))])),
    assertion(\+ local_web_launcher:loopback_request([host('evil.example'), peer(ip(127,0,0,1))])),
    assertion(\+ local_web_launcher:loopback_request([host(localhost), peer(ip(192,168,1,5))])).

%   Terminal I/O between an actor and a page is relayed in the page's
%   connection: the relayed output or prompt names the actor that wrote,
%   and the page's acknowledgement or answer goes back to it. The page's
%   commands come as JSON: their names are strings.
test(terminal_io_names_the_actor,
     [ cleanup(( retractall(local_web_traffic:pending(_, _)),
                 retractall(local_web_traffic:queue_origin(_, _)),
                 retractall(local_web_traffic:io_request_actor(_, _)) )) ]) :-
    retractall(local_web_traffic:self_url_cache(_)),
    retractall(local_web_traffic:pending(_, _)),
    Page = 'http://localhost:3060', Q = '$test_queue',
    assertz(local_web_traffic:queue_origin(Q, Page)),
    A = "12@http://localhost:3061",
    % In the page's connection thread, which is no actor (this test's main thread is one).
    thread_create(( local_web_traffic:browser_reply_event(Q, browser_io_request("r1", _{type:output, pid:12, data:"hello\n"})),
                    local_web_traffic:browser_command_event(Q, _{command:"browser_io_reply", request_id:"r1", status:ok}),
                    local_web_traffic:browser_reply_event(Q, '$input_prompt'(12@'http://localhost:3061', correlated(k), '|: ')),
                    local_web_traffic:browser_command_event(Q, _{command:"toplevel_respond", pid:"12@http://localhost:3061", input:"yes"}),
                    % An acknowledgement the node did not ask for names no actor.
                    local_web_traffic:browser_command_event(Q, _{command:"browser_io_reply", request_id:"r9", status:ok}) ),
                  Thread),
    thread_join(Thread, Status),
    assertion(Status == true),
    findall(K-X, local_web_traffic:pending(_, event(_, _, K, _, _, _, X)), Es),
    assertion(Es = [browser_io_request-_{fromActor:A}, browser_io_reply-_{toActor:A},
                    '$input_prompt'-_{fromActor:A}, toplevel_respond-_{toActor:A},
                    browser_io_reply-_{}]),
    assertion(\+ local_web_traffic:io_request_actor(_, _)).

%   The home node, which this process is (the launcher is loaded), does not
%   listen for its actors: they are the hub's own work, not traffic.
test(the_home_node_reports_no_actors,
     [ cleanup(ignore(unlisten(local_web_traffic, web_prolog(_), _))) ]) :-
    assertion(local_web_traffic:home_node),
    local_web_traffic:observe_actors,
    assertion(\+ broadcast:listener(web_prolog(_), local_web_traffic, _, _)).

:- end_tests(local_web_traffic).
