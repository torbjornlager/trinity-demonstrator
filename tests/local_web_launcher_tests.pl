/*  The local web's launcher (docs/LOCAL_WEB_PLAN.md, slice 2):
    examples/services/local_web_launcher.pl.

    Units only: the admin routes' checks, a launched node's settings, and
    what a request to describe a node may say. No process is started here;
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

run :-
    run_tests([local_web_admin_checks, local_web_settings, local_web_requests]).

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
    assertion(local_web_launcher:loopback_origin('http://localhost:3061')),
    assertion(local_web_launcher:loopback_origin('http://127.0.0.1:3099')),
    assertion(\+ local_web_launcher:loopback_origin('http://evil.example:3061')),
    assertion(\+ local_web_launcher:loopback_origin('http://localhost.evil.example:3061')),
    assertion(\+ local_web_launcher:loopback_origin('http://localhost')).

:- end_tests(local_web_admin_checks).

:- begin_tests(local_web_settings,
               [ setup(assertz(local_web_launcher:home(3060, 'http://localhost:3060'))),
                 cleanup(retractall(local_web_launcher:home(_, _))) ]).

test(a_launched_node_gets_its_own_settings) :-
    launch_environment(alpha, [port(3061), profile(isotope), description('Family relations'),
                               shared_db('/tmp/alpha.pl')], Env),
    forall(member(K=V, [ 'WP_PORT'=3061, 'WP_PUBLIC_URL'='http://localhost:3061',
                         'WP_PROFILE'=isotope, 'WP_AUTH'=open, 'WP_ACK_PUBLIC'=yes,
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

:- begin_tests(local_web_requests,
               [ setup(requests_setup), cleanup(requests_cleanup) ]).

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
