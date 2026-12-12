/*  Discovery hub tests (docs/DISCOVERY_HUB_PLAN.md, slice 1).

    Two layers:

      - `discovery_status`: the pure read-side status derivation from
        discovery_directory.pl, driven with controlled timestamps so it
        is deterministic (no sleeps).
      - `discovery_integration`: a hub node + a live peer + a dead URL,
        with a bounded wait for the boot sweep to populate the replica.
        Network-timing sensitive, so it is kept out of the tiered gate
        and run on its own.

    Run (from the repo root):

      SWIPL=/Applications/SWI-Prolog.app/Contents/MacOS/swipl
      $SWIPL -q -g "consult('tests/discovery_hub_tests.pl'), \
                    (run -> halt(0) ; halt(1))"
*/

:- ['../load.pl'].

:- use_module(library(web_prolog)).
:- use_module(library(web_prolog/rpc)).
:- use_module(library(plunit)).
:- use_module(library(http/thread_httpd), [http_stop_server/2]).
:- use_module(library(http/http_open), [http_open/3]).
:- use_module(library(http/json), [json_read_dict/2]).
:- use_module(library(http/thread_httpd), [http_server/2]).
:- use_module(library(http/http_json), [reply_json_dict/1]).
:- use_module(library(http/http_client), [http_post/4]).

%  The read side, loaded here so we can drive its dynamic replica facts
%  directly with known timestamps.  A plain (non-module) file's clauses
%  load into `user` regardless of the module/1 option, so the status
%  tests below reference node_record/2 et al. unqualified (i.e. user:).
:- prolog_load_context(directory, Dir),
   atom_concat(Dir, '/../examples/services/discovery_directory.pl', DirFile),
   load_files(DirFile, []).

:- use_module('../examples/services/discovery_hub.pl').

run :-
    %  Unit suites that read discovery_directory.pl's clauses in `user`
    %  run first: starting a hub reloads that file into the hub node's
    %  own module, which takes its clauses away from `user`.
    run_tests([discovery_status, registration_units, discovery_integration,
               registration_integration,
               relation_conjunction, relation_provides_exclusion,
               node_resident_provides,
               dependent_undefined_call, dependent_custom_import]).


                /*******************************
                *       STATUS DERIVATION      *
                *******************************/

%  Build a replica record dict with the given observed timestamps and
%  publish it as the single current generation.
seed_replica(Id, LastSeen, LastError) :-
    retractall(node_record_gen(_, _, _)),
    retractall(current_gen(_)),
    Rec = node{
        id: Id, url: 'http://x', description: "", profile: actor, auth: open, version: "",
        services: [], provides: [],
        last_seen: LastSeen, last_error: LastError, latency_ms: 7
    },
    assertz(node_record_gen(1, Id, Rec)),
    assertz(current_gen(1)).

%  A two-node replica: UpId fresh (→ up), DownId never seen (→ down).
%  Defined in `user` (like seed_replica/3) so its assert/retract hit
%  user:node_record_gen rather than a plunit test module's local copy.
seed_replica_pair(UpId, DownId) :-
    retractall(node_record_gen(_, _, _)),
    retractall(current_gen(_)),
    get_time(F), Now is integer(F),
    base_record(UpId, Now, Up),
    base_record(DownId, 0, Down),
    assertz(node_record_gen(1, UpId, Up)),
    assertz(node_record_gen(1, DownId, Down)),
    assertz(current_gen(1)).

base_record(Id, LastSeen, node{
        id: Id, url: u, description: "",
        profile: actor, auth: open, version: "", services: [], provides: [],
        last_seen: LastSeen, last_error: 0, latency_ms: 1
    }).

%  One fresh record with given profile + harvested capabilities (in user,
%  so the assert hits user:node_record_gen, not a plunit module's copy).
seed_record(Id, Profile, Services, Provides) :-
    retractall(node_record_gen(_, _, _)),
    retractall(current_gen(_)),
    get_time(F), Now is integer(F),
    Rec = node{id: Id, url: u, description: "",
               profile: Profile, auth: open, version: "",
               services: Services, provides: Provides,
               last_seen: Now, last_error: 0, latency_ms: 1},
    assertz(node_record_gen(1, Id, Rec)),
    assertz(current_gen(1)).

%  Two fresh actor/up records with the given provides lists (in user).
seed_pair_provides(Id1, Provides1, Id2, Provides2) :-
    retractall(node_record_gen(_, _, _)),
    retractall(current_gen(_)),
    get_time(F), Now is integer(F),
    R1 = node{id:Id1, url:u, description: "", profile:actor,
              auth:open, version:"", services:[], provides:Provides1,
              last_seen:Now, last_error:0, latency_ms:1},
    R2 = node{id:Id2, url:u, description: "", profile:actor,
              auth:open, version:"", services:[], provides:Provides2,
              last_seen:Now, last_error:0, latency_ms:1},
    assertz(node_record_gen(1, Id1, R1)),
    assertz(node_record_gen(1, Id2, R2)),
    assertz(current_gen(1)).

:- begin_tests(discovery_status).

test(fresh_success_is_up, S == up) :-
    get_time(F), Now is integer(F),
    seed_replica(n1, Now, 0),
    node_status(n1, S).

test(fresh_but_newer_error_is_unreachable, S == unreachable) :-
    get_time(F), Now is integer(F),
    Err is Now + 1,                        % error strictly newer than seen
    seed_replica(n1, Now, Err),
    node_status(n1, S).

test(stale_success_is_down, S == down) :-
    get_time(F), Now is integer(F),
    Old is Now - 100,                      % past the 75s TTL
    seed_replica(n1, Old, 0),
    node_status(n1, S).

test(never_seen_is_down, S == down) :-
    seed_replica(n1, 0, 0),
    node_status(n1, S).

test(old_error_does_not_supersede_fresh_success, S == up) :-
    get_time(F), Now is integer(F),
    OldErr is Now - 10,                    % error older than the latest seen
    seed_replica(n1, Now, OldErr),
    node_status(n1, S).

test(fresh_maintenance_is_maintenance, S == maintenance) :-
    retractall(user:node_record_gen(_, _, _)),
    retractall(user:current_gen(_)),
    get_time(F), Now is integer(F),
    Rec = node{id:n1, url:u, description: "",
               profile:actor, auth:open, version:"",
               services:[], provides:[],
               maintenance:true,
               last_seen:Now, last_error:0, latency_ms:1},
    assertz(user:node_record_gen(1, n1, Rec)),
    assertz(user:current_gen(1)),
    node_status(n1, S).

test(stale_maintenance_is_down, S == down) :-
    retractall(user:node_record_gen(_, _, _)),
    retractall(user:current_gen(_)),
    get_time(F), Old is integer(F) - 100,
    Rec = node{id:n1, url:u, description: "",
               profile:actor, auth:open, version:"",
               services:[], provides:[],
               maintenance:true,
               last_seen:Old, last_error:0, latency_ms:1},
    assertz(user:node_record_gen(1, n1, Rec)),
    assertz(user:current_gen(1)),
    node_status(n1, S).

test(record_carries_derived_status_and_seed_fields) :-
    get_time(F), Now is integer(F),
    seed_replica(n2, Now, 0),
    node_record(n2, R),
    assertion(get_dict(status, R, up)),
    assertion(get_dict(url, R, 'http://x')),
    assertion(get_dict(latency_ms, R, 7)).

test(query_relations_filter, Ids == [n1]) :-
    seed_replica_pair(n1, n2),
    findall(N, (node_profile(N, actor), node_status(N, up)), Ids).

test(directory_row_carries_status_and_seed_fields,
     [St, Url] == [up, 'http://x']) :-
    get_time(F), Now is integer(F),
    seed_replica(n1, Now, 0),
    node_directory_row(n1, St, _Pr, _Au, _La, _Se, Url, _Impl, _Ver, _Desc).

%  Implementation, version and description are whatever the node itself
%  reported; a record without them yields empty values, never hub text.
test(directory_row_carries_node_reported_fields,
     [Impl, Ver, Desc, Impl0, Ver0, Desc0] ==
     ['GNU Prolog', "1.6.0", "A node.", '', "", ""]) :-
    retractall(user:node_record_gen(_, _, _)),
    retractall(user:current_gen(_)),
    get_time(F), Now is integer(F),
    Reported = node{id:r1, url:u, implementation:'GNU Prolog', version:"1.6.0",
                    description:"A node.", profile:isobase, auth:open,
                    services:[], provides:[], last_seen:Now, last_error:0,
                    latency_ms:1},
    Silent = node{id:r2, url:u, profile:isobase, auth:open,
                  services:[], provides:[], last_seen:Now, last_error:0,
                  latency_ms:1},
    assertz(user:node_record_gen(1, r1, Reported)),
    assertz(user:node_record_gen(1, r2, Silent)),
    assertz(user:current_gen(1)),
    node_directory_row(r1, _, _, _, _, _, _, Impl, Ver, Desc),
    node_directory_row(r2, _, _, _, _, _, _, Impl0, Ver0, Desc0).

test(node_service_enumerates_harvested_services, Ss == [counter, pubsub_service]) :-
    seed_record(n1, actor, [counter, pubsub_service], []),
    findall(S, node_service(n1, S), Ss).

test(node_provides_enumerates_harvested_predicates, Ps == ['human/1', 'mortal/1']) :-
    seed_record(n1, actor, [], ['human/1', 'mortal/1']),
    findall(P, node_provides(n1, P), Ps).

test(profile_at_least_respects_the_lattice) :-
    seed_record(n2, isotope, [], []),
    assertion(node_profile_at_least(n2, isobase)),   % isotope >= isobase
    assertion(node_profile_at_least(n2, isotope)),
    assertion(\+ node_profile_at_least(n2, actor)).  % isotope < actor

test(capability_query_composes_on_the_replica, Ids == [n1]) :-
    %  the discovery payoff as a single conjunctive query over the replica
    seed_pair_provides(n1, ['human/1'], n2, ['mortal/1']),
    findall(N, (node_profile_at_least(N, actor), node_status(N, up),
                node_provides(N, 'human/1')), Ids).

%  n0 advertises its (possibly public) URL but is probed via localhost,
%  so the self-probe succeeds even when the public name does not hairpin.
test(self_probe_targets_localhost_not_public_url,
     [Url, ProbeUrl] == ['https://hub.example.com', 'http://localhost:3060']) :-
    N0 = node{id:n0, url:'https://hub.example.com', probe_url:'https://hub.example.com',
              description: "", profile:unknown, auth:unknown,
              version:"", services:[], provides:[], last_seen:0, last_error:0, latency_ms:0},
    discovery_hub:localize_probe_url(3060, N0, Node),
    get_dict(url, Node, Url),
    get_dict(probe_url, Node, ProbeUrl).

test(peer_probe_url_is_left_public, ProbeUrl == 'https://n3.example.com') :-
    N3 = node{id:n3, url:'https://n3.example.com', probe_url:'https://n3.example.com',
              description: "", profile:unknown, auth:unknown,
              version:"", services:[], provides:[], last_seen:0, last_error:0, latency_ms:0},
    discovery_hub:localize_probe_url(3060, N3, Node),
    get_dict(probe_url, Node, ProbeUrl).

%  A seed_probe_url/2 gives a node an internal probe target while its
%  public display url is unchanged (co-located nodes, e.g. http://n5:3060).
test(seed_probe_url_overrides_probe_target,
     [Url, ProbeUrl] == ['https://n5.example.com', 'http://n5:3060']) :-
    setup_call_cleanup(
        ( discovery_hub:clear_seed,
          discovery_hub:assertz(seed_node(n5, 'https://n5.example.com')),
          discovery_hub:assertz(seed_probe_url(n5, 'http://n5:3060')) ),
        ( discovery_hub:seed_to_node(Node),
          get_dict(url, Node, Url),
          get_dict(probe_url, Node, ProbeUrl) ),
        discovery_hub:clear_seed).

test(seed_without_probe_url_falls_back_to_display_url, ProbeUrl == 'https://n2.example.com') :-
    setup_call_cleanup(
        ( discovery_hub:clear_seed,
          discovery_hub:assertz(seed_node(n2, 'https://n2.example.com')) ),
        ( discovery_hub:seed_to_node(Node),
          get_dict(probe_url, Node, ProbeUrl) ),
        discovery_hub:clear_seed).

test(published_record_drops_internal_probe_url) :-
    N = node{id:n0, url:u, probe_url:'http://localhost:3060', description: "", profile:actor, auth:open, version:"",
             services:[], provides:[], last_seen:1, last_error:0, latency_ms:1},
    discovery_hub:published_record(N, Rec),
    assertion(\+ get_dict(probe_url, Rec, _)),
    assertion(get_dict(url, Rec, u)).

%  node_self_contained reads the harvested portability flag, defaulting
%  to `unknown` for a record that predates the field (or is unprobed).
test(self_contained_defaults_unknown, V == unknown) :-
    seed_replica(scn, 100, 0),          % seed_replica/3 sets no self_contained
    node_self_contained(scn, V).

test(self_contained_read_from_record, V == false) :-
    retractall(user:node_record_gen(_, _, _)),
    retractall(user:current_gen(_)),
    Rec = node{id:scr, url:u, description: "",
               profile:actor, auth:open, version:"", services:[], provides:[],
               self_contained:false,
               last_seen:100, last_error:0, latency_ms:0},
    assertz(user:node_record_gen(1, scr, Rec)),
    assertz(user:current_gen(1)),
    node_self_contained(scr, V).

:- end_tests(discovery_status).


                /*******************************
                *         INTEGRATION          *
                *******************************/

%  Bounded poll: succeed as soon as Goal does, or fail after ~Tries.
wait_until(_, 0) :- !, fail.
wait_until(Goal, Tries) :-
    ( call(Goal) -> true ; sleep(0.2), T1 is Tries - 1, wait_until(Goal, T1) ).

hub_port(3970).
peer_port(3971).

integration_setup :-
    peer_port(Peer),
    node(Peer, [profile(isobase)]),
    set_seed([
        seed_node(n1, 'http://localhost:3971'),
        seed_node(n2, 'http://localhost:3999')
    ]),
    hub_port(Hub),
    % Keep the existing multi-node ACTOR fixture. The deployed RELATION
    % route is separately checked with an owned running hub and browser.
    start_discovery_hub(Hub).

integration_cleanup :-
    catch(stop_discovery_hub, _, true),
    hub_port(Hub), peer_port(Peer),
    catch(http_stop_server(Hub, []), _, true),
    catch(http_stop_server(Peer, []), _, true),
    clear_seed.

:- begin_tests(discovery_integration,
               [ setup(integration_setup),
                 cleanup(integration_cleanup) ]).

test(live_peer_probed_up, [LiveStatus, LiveProfile] == [up, isobase]) :-
    hub_url(Hub),
    wait_until(rpc(Hub, node_status(n1, up)), 25),
    rpc(Hub, node_status(n1, LiveStatus)),
    rpc(Hub, node_profile(n1, LiveProfile)).

test(dead_node_is_down, S == down) :-
    hub_url(Hub),
    rpc(Hub, node_status(n2, S)).

test(seed_url_preserved_through_probe, Url == 'http://localhost:3971') :-
    hub_url(Hub),
    wait_until(rpc(Hub, node_status(n1, up)), 25),
    rpc(Hub, node_record(n1, R)),
    get_dict(url, R, Url).

%  The hub publishes no claims of its own: a node it never reached has
%  no implementation, version or description.
%  (Over rpc/2 an empty string may arrive as [], so accept either.)
test(unprobed_node_reports_nothing_about_itself) :-
    hub_url(Hub),
    rpc(Hub, node_directory_row(n2, down, _, _, _, _, _,
                                Implementation, Version, Description)),
    assertion(Implementation == ''),
    forall(member(Text, [Version, Description]),
           assertion(( Text == "" ; Text == [] ))).

test(hub_appears_in_its_own_directory, S == up) :-
    hub_url(Hub),
    wait_until(rpc(Hub, node_status(n0, up)), 25),
    rpc(Hub, node_status(n0, S)).

%  End-to-end harvest: the live peer runs the default (self-contained)
%  shared DB, so once probed the hub's replica reports it self-contained.
test(live_peer_self_contained_harvested, V == true) :-
    hub_url(Hub),
    wait_until(rpc(Hub, node_status(n1, up)), 25),
    rpc(Hub, node_self_contained(n1, V)).

:- end_tests(discovery_integration).

hub_url(Url) :-
    hub_port(Port),
    format(atom(Url), 'http://localhost:~w', [Port]).


                /*******************************
                *    RELATION CONJUNCTIONS     *
                *******************************/

%  A RELATION node serves a conjunction of *advertised* relations (a
%  join), but still refuses arbitrary goals and non-conjunction control
%  constructs.  See DEVIATIONS.md (2026-06-16).

rel_port(3973).

rel_url(Url) :- rel_port(P), format(atom(Url), 'http://localhost:~w', [P]).

:- dynamic rel_db_file/1.

relation_setup :-
    tmp_file_stream(text, File, S),
    write(S, "relation_filter(a(_)).\nrelation_filter(b(_)).\n\c
              a(1).\na(2).\nb(2).\n"),
    close(S),
    retractall(rel_db_file(_)),
    assertz(rel_db_file(File)),
    rel_port(P),
    node(P, [profile(relation), load_shared_db_file(File)]).

relation_cleanup :-
    rel_port(P),
    catch(http_stop_server(P, []), _, true),
    ( rel_db_file(F) -> catch(delete_file(F), _, true) ; true ),
    retractall(rel_db_file(_)).

:- begin_tests(relation_conjunction,
               [ setup(relation_setup), cleanup(relation_cleanup) ]).

test(single_advertised_relation_ok, Xs == [1, 2]) :-
    rel_url(U),
    findall(X, rpc(U, a(X)), Xs).

test(conjunction_of_advertised_relations_joins, Xs == [2]) :-
    rel_url(U),
    findall(X, rpc(U, (a(X), b(X))), Xs).

test(arbitrary_predicate_in_conjunction_refused) :-
    rel_url(U),
    catch(rpc(U, (a(X), succ_or_zero(X))), E, true),
    assertion(nonvar(E)).

test(disjunction_refused) :-
    rel_url(U),
    catch(( rpc(U, (a(X) ; b(X))), X = _ ), E, true),
    assertion(nonvar(E)).

test(bare_arbitrary_goal_refused) :-
    rel_url(U),
    catch(rpc(U, succ_or_zero(_)), E, true),
    assertion(nonvar(E)).

:- end_tests(relation_conjunction).


%  When a RELATION node advertises by parsing shared-DB clause heads (no
%  explicit relation_filter), `provides/1` is excluded — it is an
%  owner-curated capability list for /node_info, not a queryable relation.

relp_port(3974).
relp_url(Url) :- relp_port(P), format(atom(Url), 'http://localhost:~w', [P]).

:- dynamic relp_db_file/1.

relation_provides_setup :-
    tmp_file_stream(text, File, S),
    %  seen/1 has a variable head, so its advertised pattern is general
    %  (source-parsed fact heads keep their constants — a separate quirk).
    write(S, "provides(secret/1).\nvisible(1).\nvisible(2).\nseen(X) :- visible(X).\n"),
    close(S),
    retractall(relp_db_file(_)),
    assertz(relp_db_file(File)),
    relp_port(P),
    node(P, [profile(relation), load_shared_db_file(File)]).

relation_provides_cleanup :-
    relp_port(P),
    catch(http_stop_server(P, []), _, true),
    ( relp_db_file(F) -> catch(delete_file(F), _, true) ; true ),
    retractall(relp_db_file(_)).

:- begin_tests(relation_provides_exclusion,
               [ setup(relation_provides_setup), cleanup(relation_provides_cleanup) ]).

test(source_parsed_relation_is_served, Xs == [1, 2]) :-
    relp_url(U),
    findall(X, rpc(U, seen(X)), Xs).

test(provides_is_not_an_advertised_relation) :-
    relp_url(U),
    catch(rpc(U, provides(_)), E, true),
    assertion(nonvar(E)).

:- end_tests(relation_provides_exclusion).


%  /node_info's `provides` is derived from the shared DB itself (no
%  hand-curated provides/1 list): the node-resident predicates the DB
%  defines OR imports via use_module/2, with the I/O prelude, the actor
%  API, SWI built-ins, and the control facts (provides/1, relation_filter/1)
%  subtracted.

nrp_port(3975).
nrp_url(Url) :- nrp_port(P), format(atom(Url), 'http://localhost:~w', [P]).

:- dynamic nrp_db_file/1.

node_resident_provides_setup :-
    tmp_file_stream(text, File, S),
    write(S, ":- use_module(library(lists), [last/2]).\n\c
              local_fact(1).\n\c
              local_rule(X) :- local_fact(X).\n\c
              provides(ignored/9).\n"),
    close(S),
    retractall(nrp_db_file(_)),
    assertz(nrp_db_file(File)),
    nrp_port(P),
    node(P, [profile(isobase), load_shared_db_file(File)]).

node_resident_provides_cleanup :-
    nrp_port(P),
    catch(http_stop_server(P, []), _, true),
    ( nrp_db_file(F) -> catch(delete_file(F), _, true) ; true ),
    retractall(nrp_db_file(_)).

node_info_at(Port, Dict) :-
    format(atom(InfoURL), 'http://localhost:~w/node_info', [Port]),
    setup_call_cleanup(
        http_open(InfoURL, Stream, [request_header('Accept'='application/json')]),
        json_read_dict(Stream, Dict),
        close(Stream)).

fetch_provides(Provides) :-
    nrp_port(P),
    node_info_at(P, Dict),
    Provides = Dict.provides.

%  json_read_dict may surface JSON booleans as true/false or @(true)/@(false).
dh_truthy(true).   dh_truthy(@(true)).
dh_falsy(false).   dh_falsy(@(false)).

:- begin_tests(node_resident_provides,
               [ setup(node_resident_provides_setup),
                 cleanup(node_resident_provides_cleanup) ]).

test(includes_locally_defined) :-
    fetch_provides(P),
    assertion(memberchk("local_fact/1", P)),
    assertion(memberchk("local_rule/1", P)).

test(includes_use_module_imports) :-
    fetch_provides(P),
    assertion(memberchk("last/2", P)).

test(excludes_control_facts) :-
    fetch_provides(P),
    assertion(\+ memberchk("provides/1", P)).

test(excludes_io_prelude_and_builtins) :-
    fetch_provides(P),
    assertion(\+ memberchk("write/1", P)),
    assertion(\+ memberchk("nl/0", P)),
    assertion(\+ memberchk("atom/1", P)).

%  A library import (use_module(library(lists))) is universally
%  resolvable, so a DB using only locals + libraries stays self-contained.
test(self_contained_with_library_import) :-
    nrp_port(P),
    node_info_at(P, Dict),
    assertion(dh_truthy(Dict.self_contained)).

:- end_tests(node_resident_provides).


%  self_contained = false when the shared DB calls a predicate that is
%  undefined here (the manuscript's `philosopher/1` case): copy this DB to
%  another node and it would not work.

dep_undef_port(3976).

:- dynamic dep_undef_file/1.

dependent_undefined_setup :-
    tmp_file_stream(text, File, S),
    write(S, "mortal(X) :- human(X).\n\c
              human(socrates).\n\c
              human(X) :- philosopher(X).\n"),
    close(S),
    retractall(dep_undef_file(_)),
    assertz(dep_undef_file(File)),
    dep_undef_port(P),
    node(P, [profile(isobase), load_shared_db_file(File)]).

dependent_undefined_cleanup :-
    dep_undef_port(P),
    catch(http_stop_server(P, []), _, true),
    ( dep_undef_file(F) -> catch(delete_file(F), _, true) ; true ),
    retractall(dep_undef_file(_)).

:- begin_tests(dependent_undefined_call,
               [ setup(dependent_undefined_setup),
                 cleanup(dependent_undefined_cleanup) ]).

test(undefined_call_is_dependent) :-
    dep_undef_port(P),
    node_info_at(P, Dict),
    assertion(dh_falsy(Dict.self_contained)).

:- end_tests(dependent_undefined_call).


%  self_contained = false when the DB imports from a custom (non-library)
%  module: that module would not travel with the DB.

dep_cust_port(3977).

:- dynamic dep_cust_file/1.
:- dynamic dep_cust_mod_file/1.

dependent_custom_import_setup :-
    tmp_file(custommod, Base),
    atom_concat(Base, '.pl', ModFile),
    setup_call_cleanup(
        open(ModFile, write, MS),
        format(MS, ":- module(custommod, [philosopher/1]).~nphilosopher(plato).~n", []),
        close(MS)),
    tmp_file_stream(text, DbFile, DS),
    format(DS, ":- use_module('~w').~nmortal(X) :- philosopher(X).~n", [ModFile]),
    close(DS),
    retractall(dep_cust_file(_)),
    retractall(dep_cust_mod_file(_)),
    assertz(dep_cust_file(DbFile)),
    assertz(dep_cust_mod_file(ModFile)),
    dep_cust_port(P),
    node(P, [profile(isobase), load_shared_db_file(DbFile)]).

dependent_custom_import_cleanup :-
    dep_cust_port(P),
    catch(http_stop_server(P, []), _, true),
    ( dep_cust_file(F) -> catch(delete_file(F), _, true) ; true ),
    ( dep_cust_mod_file(M) -> catch(delete_file(M), _, true) ; true ),
    retractall(dep_cust_file(_)),
    retractall(dep_cust_mod_file(_)).

:- begin_tests(dependent_custom_import,
               [ setup(dependent_custom_import_setup),
                 cleanup(dependent_custom_import_cleanup) ]).

test(custom_import_is_dependent) :-
    dep_cust_port(P),
    node_info_at(P, Dict),
    assertion(dh_falsy(Dict.self_contained)).

:- end_tests(dependent_custom_import).



                /*******************************
                *  OPEN SELF-REGISTRATION (§5.1)*
                *******************************/

%  Pure parts of registration: address canonicalisation, ids, the opt-in
%  rule, location harvesting, withdrawal and eviction, and the new
%  read-side relations.

reg_state(Nodes, hub{module:user, gen:0, nodes:Nodes, hub_url:'https://hub.example', token:t}).

reg_record(Id, Url, LastSeen, RegisteredAt, node{
        id:Id, tier:registered, url:Url, probe_url:Url, seed_location:none,
        location:none, registered_at:RegisteredAt, implementation:'',
        description:"", profile:isobase, auth:open, version:"", services:[],
        provides:[], self_contained:unknown, maintenance:false,
        last_seen:LastSeen, last_error:0, latency_ms:1 }).

:- begin_tests(registration_units).

test(canonical_url_normalises,
     Us == ['https://prolog.example.org', 'https://prolog.example.org:8443/node',
            'http://localhost:3981']) :-
    discovery_hub:canonical_url('HTTPS://Prolog.Example.org:443/', U1),
    discovery_hub:canonical_url(' https://prolog.example.org:8443/node/ ', U2),
    discovery_hub:canonical_url("http://localhost:3981", U3),
    Us = [U1, U2, U3].

test(canonical_url_rejects_other_schemes_and_junk) :-
    assertion(\+ discovery_hub:canonical_url('ftp://example.org', _)),
    assertion(\+ discovery_hub:canonical_url('not a url', _)),
    assertion(\+ discovery_hub:canonical_url('https://user@example.org', _)),
    assertion(\+ discovery_hub:canonical_url('', _)).

test(ids_come_from_the_host, Ids == ['prolog.example.org', 'localhost:3981', 'node-n7']) :-
    discovery_hub:url_default_id('https://prolog.example.org', I1),
    discovery_hub:url_default_id('http://localhost:3981', I2),
    discovery_hub:url_default_id('https://n7', I3),          % nN stays reserved
    Ids = [I1, I2, I3].

test(id_clash_gets_a_suffix, Id == 'a.example-2') :-
    reg_record('a.example', 'https://a.example', 1, 1, N),
    discovery_hub:unique_id('a.example', [N], 1, Id).

test(private_and_loopback_addresses_are_not_public) :-
    forall(member(A, [ip(127,0,0,1), ip(10,1,2,3), ip(192,168,1,1), ip(172,20,0,1),
                      ip(169,254,0,1), ip(100,64,0,1), ip(0,0,0,0), ip(224,0,0,1)]),
           assertion(\+ discovery_hub:public_address(A))),
    assertion(discovery_hub:public_address(ip(93,184,216,34))).

%  Each case names its expected result, so a resolver that always fails
%  (as tcp_host_to_address/2 does for names in SWI-Prolog 11.0.0) cannot
%  make these pass: localhost and the IP literals resolve without DNS.
test(address_checks_by_default,
     Rs == [unsafe, unsafe, unsafe, unsafe, unsafe, safe]) :-
    setup_call_cleanup(
        retractall(discovery_hub:registration_option(_, _)),
        findall(R,
                ( member(U, [ 'http://93.184.216.34',     % not https
                              'https://127.0.0.1',
                              'https://localhost',         % resolves to loopback
                              'https://10.0.0.1',
                              'https://[::1]',
                              'https://93.184.216.34' ]),  % public literal
                  discovery_hub:address_check(U, R) ),
                Rs),
        retractall(discovery_hub:registration_option(_, _))).

test(localhost_resolves_through_the_resolver) :-
    discovery_hub:resolve_all(localhost, As),
    assertion(memberchk(ip(127,0,0,1), As)).

test(ipv6_ranges) :-
    forall(member(A, [ip(0,0,0,0,0,0,0,1), ip(0xfd12,0,0,0,0,0,0,1), ip(0xfe80,0,0,0,0,0,0,1),
                      ip(0xff02,0,0,0,0,0,0,1), ip(0x2001,0x0db8,0,0,0,0,0,1),
                      ip(0,0,0,0,0,0xffff,0x7f00,1)]),          % ::ffff:127.0.0.1
           assertion(\+ discovery_hub:public_address(A))),
    assertion(discovery_hub:public_address(ip(0x2606,0x2800,0x21f,0xcb07,0x6820,0x80da,0xaf6b,0x8b2c))).

test(unresolvable_host_is_reported_as_such, R == unresolved) :-
    setup_call_cleanup(
        retractall(discovery_hub:registration_option(_, _)),
        discovery_hub:address_check('https://no-such-host.invalid', R),
        retractall(discovery_hub:registration_option(_, _))).

test(opt_in_rule, As == [ok, not_opted_in, self_url_mismatch('https://other.example'),
                         self_url_mismatch('')]) :-
    Hub = 'https://hub.example',
    Url = 'https://node.example',
    discovery_hub:admission_answer(Url,
        _{self_url:"https://node.example/", discovery_hubs:["https://HUB.example/"]}, Hub, A1),
    discovery_hub:admission_answer(Url, _{self_url:"https://node.example"}, Hub, A2),
    discovery_hub:admission_answer(Url,
        _{self_url:"https://other.example", discovery_hubs:["https://hub.example"]}, Hub, A3),
    discovery_hub:admission_answer(Url, _{discovery_hubs:["https://hub.example"]}, Hub, A4),
    As = [A1, A2, A3, A4].

test(location_harvested_when_well_formed) :-
    discovery_hub:info_location(_{location:_{lat: -27.47, lng:153.03, place:"Brisbane"}}, none, L1),
    assertion(L1 == loc{lat:(-27.47), lng:153.03, place:"Brisbane"}),
    discovery_hub:info_location(_{location:_{lat:200, lng:0}}, none, L2),
    assertion(L2 == none),
    Seed = loc{lat:57.7, lng:11.97, place:"Gothenburg"},
    discovery_hub:info_location(_{}, Seed, L3),
    assertion(L3 == Seed).

test(withdrawn_opt_in_removes_a_registered_node, Ids == []) :-
    reg_record(r1, 'https://node.example', 1, 1, N),
    reg_state([N], S0),
    Info = _{self_url:"https://node.example", discovery_hubs:[]},
    discovery_hub:apply_probe(r1, ok(Info, 5), S0, S),
    findall(Id, ( member(X, S.nodes), Id = X.id ), Ids).

test(continued_opt_in_keeps_the_node, Ids == [r1]) :-
    reg_record(r1, 'https://node.example', 1, 1, N),
    reg_state([N], S0),
    Info = _{self_url:"https://node.example", discovery_hubs:["https://hub.example"]},
    discovery_hub:apply_probe(r1, ok(Info, 5), S0, S),
    findall(Id, ( member(X, S.nodes), Id = X.id ), Ids).

test(eviction_after_long_downtime) :-
    get_time(F), Now is integer(F),
    Week is 7 * 86400,
    Old is Now - Week - 10,
    reg_record(gone, u, Old, Old, Gone),
    reg_record(fresh, u, Now, Old, Fresh),
    reg_record(new, u, 0, Now, New),                      % never seen, just admitted
    assertion(discovery_hub:stale_registered(Now, Week, Gone)),
    assertion(\+ discovery_hub:stale_registered(Now, Week, Fresh)),
    assertion(\+ discovery_hub:stale_registered(Now, Week, New)).

test(curated_nodes_are_never_evicted) :-
    get_time(F), Now is integer(F),
    Curated = node{id:n1, url:u, last_seen:0, last_error:0},
    assertion(\+ discovery_hub:stale_registered(Now, 1, Curated)).

test(read_side_tier_location_and_place) :-
    retractall(user:node_record_gen(_, _, _)),
    retractall(user:current_gen(_)),
    get_time(F), Now is integer(F),
    reg_record(r1, 'https://node.example', Now, Now, R0),
    R = R0.put(location, loc{lat:60.17, lng:24.94, place:"Helsinki"}),
    del_dict(seed_location, R, _, R1),
    Curated = node{id:n1, url:u, description:"", profile:actor, auth:open,
                   version:"", services:[], provides:[], last_seen:Now,
                   last_error:0, latency_ms:1},
    assertz(user:node_record_gen(1, r1, R1)),
    assertz(user:node_record_gen(1, n1, Curated)),
    assertz(user:current_gen(1)),
    assertion(node_tier(r1, registered)),
    assertion(node_tier(n1, curated)),
    assertion(node_location(r1, 60.17, 24.94)),
    assertion(node_place(r1, "Helsinki")),
    assertion(\+ node_location(n1, _, _)),
    assertion(node_registered_at(r1, Now)).

test(seed_file_is_read_as_utf8, Codes == [0'S,0'k,0'\xE4,0'r]) :-
    tmp_file_stream(File, Out, [encoding(utf8), extension(pl)]),
    format(Out, "seed_location(x1, 57.988, 11.546, 'Sk\xE4rhamn').~n", []),
    close(Out),
    setup_call_cleanup(
        true,
        ( discovery_hub:read_seed_terms(File, [seed_location(x1, _, _, Place)]),
          atom_codes(Place, All), length(Codes, 4), append(Codes, _, All) ),
        delete_file(File)).

test(published_record_drops_seed_location) :-
    reg_record(r1, u, 1, 1, N),
    discovery_hub:published_record(N, Rec),
    assertion(\+ get_dict(seed_location, Rec, _)),
    assertion(\+ get_dict(probe_url, Rec, _)).

%  A local hub (docs/LOCAL_WEB_PLAN.md §3.3) turns the check round: http
%  and https to loopback only, never a private or public address.
test(loopback_mode_admits_loopback_only,
     Rs == [safe, safe, safe, unsafe, unsafe, unsafe, unsafe, unresolved]) :-
    setup_call_cleanup(
        ( retractall(discovery_hub:registration_option(_, _)),
          set_registration_options([allow_unsafe_addresses(loopback)]) ),
        findall(R,
                ( member(U, [ 'http://localhost:3061',
                              'https://127.0.0.1',
                              'http://[::1]:3061',
                              'http://10.0.0.1',
                              'http://192.168.1.20:3061',
                              'https://93.184.216.34',      % public literal
                              'gopher://localhost',
                              'http://no-such-host.invalid' ]),
                  discovery_hub:address_check(U, R) ),
                Rs),
        retractall(discovery_hub:registration_option(_, _))).

test(admission_values_are_checked, error(domain_error(oneof([true, false, loopback]), maybe), _)) :-
    set_registration_options([allow_unsafe_addresses(maybe)]).

test(hub_scope_follows_admission, Scopes == [public, local, public]) :-
    setup_call_cleanup(
        retractall(discovery_hub:registration_option(_, _)),
        ( discovery_hub:hub_scope(S1),
          set_registration_options([allow_unsafe_addresses(loopback)]),
          discovery_hub:hub_scope(S2),
          set_registration_options([allow_unsafe_addresses(true)]),
          discovery_hub:hub_scope(S3),
          Scopes = [S1, S2, S3] ),
        retractall(discovery_hub:registration_option(_, _))).

%  A configured seed without peers lists the hub alone; an unconfigured
%  one still gets the default public seed.
test(configured_empty_seed_lists_the_hub_alone,
     [Alone, Default] == [[n0-'http://localhost:3060'], [n0, n1, n2, n3, n4]]) :-
    setup_call_cleanup(
        true,
        ( set_seed([]),
          discovery_hub:ensure_seed('http://localhost:3060'),
          findall(I-U, discovery_hub:seed_node(I, U), Alone),
          clear_seed,
          discovery_hub:ensure_seed('http://localhost:3060'),
          findall(I, discovery_hub:seed_node(I, _), Default0),
          msort(Default0, Default) ),
        clear_seed).

:- end_tests(registration_units).


%  A running hub and small stub servers that each serve a fixed
%  /node_info and answer /call.  The stubs stand in for nodes whose
%  /node_info already carries the plan §5.1 fields.

reg_hub_port(3980).
reg_hub_url(Url) :- reg_hub_port(P), format(atom(Url), 'http://localhost:~w', [P]).
stub_url(Port, Url) :- format(atom(Url), 'http://localhost:~w', [Port]).

:- dynamic stub_info/2.

stub_start(Port, Info) :-
    retractall(stub_info(Port, _)),
    assertz(stub_info(Port, Info)),
    http_server(stub_reply(Port), [port(Port)]).

stub_reply(Port, Request) :-
    memberchk(path(Path), Request),
    (   Path == '/node_info'
    ->  stub_info(Port, Info), reply_json_dict(Info)
    ;   Path == '/call'
    ->  reply_json_dict(_{type:success, data:[_{}], more:false})
    ;   Path == '/readyz'
    ->  format("Content-type: text/plain~n~nready~n")
    ;   format("Status: 404~nContent-type: text/plain~n~nnot found~n")
    ).

opted_in_info(Port, Info) :-
    stub_url(Port, Self), reg_hub_url(Hub),
    Info = _{ self_url:Self, discovery_hubs:[Hub], profile:isobase, auth:open,
              implementation:"Stub Prolog", version:"0.1",
              description:"A stub node that asks to be listed.",
              location:_{lat: -27.47, lng:153.03, place:"Brisbane, Australia"} }.

registration_setup :-
    retractall(discovery_hub:registration_option(_, _)),
    retractall(discovery_hub:blocked_host_fact(_)),
    retractall(discovery_hub:nomination_hit(_, _)),
    set_registration_options([allow_unsafe_addresses(true)]),
    opted_in_info(3981, A), stub_start(3981, A),
    stub_url(3982, B), stub_start(3982, _{self_url:B, profile:isobase, auth:open}),
    reg_hub_url(Hub),
    stub_start(3983, _{self_url:"http://elsewhere.example", discovery_hubs:[Hub]}),
    opted_in_info(3984, D), stub_start(3984, D),
    opted_in_info(3985, E), stub_start(3985, E),
    opted_in_info(3986, F), stub_start(3986, F),
    set_seed([seed_node(n1, 'http://localhost:3999')]),
    reg_hub_port(P),
    start_discovery_hub(P).

registration_cleanup :-
    catch(stop_discovery_hub, _, true),
    forall(member(P, [3980, 3981, 3982, 3983, 3984, 3985, 3986]),
           catch(http_stop_server(P, []), _, true)),
    retractall(stub_info(_, _)),
    retractall(discovery_hub:registration_option(_, _)),
    retractall(discovery_hub:blocked_host_fact(_)),
    retractall(discovery_hub:nomination_hit(_, _)),
    clear_seed.

:- begin_tests(registration_integration,
               [ setup(registration_setup), cleanup(registration_cleanup) ]).

test(opted_in_node_is_listed_immediately, A == listed('localhost:3981')) :-
    nominate('http://localhost:3981/', A).

test(listed_node_is_registered_and_up) :-
    reg_hub_url(Hub),
    nominate('http://localhost:3981', listed(Id)),
    wait_until(rpc(Hub, node_status(Id, up)), 25),
    rpc(Hub, node_tier(Id, Tier)),
    assertion(Tier == registered),
    rpc(Hub, node_url(Id, Url)),
    assertion(Url == 'http://localhost:3981'),
    rpc(Hub, node_implementation(Id, Impl)),
    assertion(Impl == 'Stub Prolog').

test(location_reaches_the_directory, [Lat, Lng] == [-27.47, 153.03]) :-
    reg_hub_url(Hub),
    nominate('http://localhost:3981', listed(Id)),
    rpc(Hub, node_location(Id, Lat, Lng)).

test(second_nomination_reports_the_same_id, A == listed('localhost:3981')) :-
    nominate('http://localhost:3981', _),
    nominate('HTTP://LOCALHOST:3981', A).

test(curated_nodes_stay_curated, T == curated) :-
    reg_hub_url(Hub),
    rpc(Hub, node_tier(n1, T)).

test(node_without_opt_in_is_not_listed, A == not_opted_in) :-
    reg_hub_url(Hub),
    nominate('http://localhost:3982', A),
    assertion(\+ rpc(Hub, node_id('localhost:3982'))).

test(node_claiming_another_address, A == self_url_mismatch('http://elsewhere.example')) :-
    nominate('http://localhost:3983', A).

test(dead_address_is_unreachable, A == unreachable(no_node_info)) :-
    nominate('http://localhost:3998', A).

test(bad_address_refused, A == refused(bad_address)) :-
    nominate('gopher://example.org', A).

test(unsafe_address_refused_when_not_allowed, A == refused(unsafe_address)) :-
    setup_call_cleanup(
        set_registration_options([allow_unsafe_addresses(false)]),
        nominate('http://localhost:3984', A),
        set_registration_options([allow_unsafe_addresses(true)])).

test(blocked_host_refused_and_removed) :-
    reg_hub_url(Hub),
    nominate('http://localhost:3984', listed(Id)),
    assertion(rpc(Hub, node_id(Id))),
    setup_call_cleanup(
        block_host(localhost),
        ( nominate('http://localhost:3984', A),
          assertion(A == refused(blocked)),
          assertion(wait_until(\+ rpc(Hub, node_id(Id)), 25)) ),
        unblock_host(localhost)).

test(owner_can_deregister) :-
    reg_hub_url(Hub),
    nominate('http://localhost:3985', listed(Id)),
    deregister_node(Id),
    assertion(\+ rpc(Hub, node_id(Id))).

test(capacity_cap_refuses_new_nodes) :-
    reg_hub_url(Hub),
    findall(I, rpc(Hub, node_tier(I, registered)), Regs),
    length(Regs, Count),
    setup_call_cleanup(
        set_registration_options([max_registered(Count)]),
        ( nominate('http://localhost:3985', A),
          assertion(A == refused(capacity)) ),
        set_registration_options([max_registered(200)])).

test(running_hub_publishes_its_scope, Scopes == [public, local, public]) :-
    reg_hub_url(Hub),
    rpc(Hub, hub_scope(S1)),
    setup_call_cleanup(
        set_registration_options([allow_unsafe_addresses(loopback)]),
        ( rpc(Hub, hub_scope(S2)),
          nominate('http://localhost:3985', A),
          assertion(A = listed(_)) ),
        set_registration_options([allow_unsafe_addresses(true)])),
    rpc(Hub, hub_scope(S3)),
    Scopes = [S1, S2, S3].

%   The local web's launcher (docs/LOCAL_WEB_PLAN.md, slice 2) names the
%   nodes it starts, asks for a probe once one is back, and reports a
%   process that exited, which shows the node as down at once.
test(a_launcher_names_its_node, A == listed(alpha)) :-
    nominate('http://localhost:3986', [id(alpha)], A).

test(a_name_must_be_a_node_name, As == [refused(bad_id), refused(bad_id), refused(bad_id)]) :-
    findall(A, ( member(Id, [n7, 'Alpha', 'a b']),
                 nominate('http://localhost:3986', [id(Id)], A) ), As).

test(an_exit_the_launcher_saw_is_down_at_once) :-
    reg_hub_url(Hub),
    nominate('http://localhost:3986', [id(alpha)], listed(Id)),
    assertion(Id == alpha),
    assertion(wait_until(rpc(Hub, node_status(Id, up)), 25)),
    node_exited(Id),
    rpc(Hub, node_status(Id, Down)),
    assertion(Down == down),
    rpc(Hub, node_exited_at(Id, When)),
    assertion(integer(When)),
    sleep(1.1),                       % a probe in a later second than the exit
    probe_node(Id),
    assertion(wait_until(rpc(Hub, node_status(Id, up)), 25)).

test(curated_node_cannot_be_deregistered) :-
    reg_hub_url(Hub),
    deregister_node(n1),
    assertion(rpc(Hub, node_id(n1))).

test(http_route_lists_an_opted_in_node, [Answer, Id] == ["listed", "localhost:3981"]) :-
    retractall(discovery_hub:nomination_hit(_, _)),
    reg_hub_url(Hub),
    format(atom(Route), '~w/discovery/nominate', [Hub]),
    http_post(Route, json(_{url:"http://localhost:3981"}), Reply, [json_object(dict)]),
    atom_string(Answer0, Reply.answer), atom_string(Answer0, Answer),
    atom_string(Id0, Reply.id), atom_string(Id0, Id).

test(http_route_explains_a_missing_opt_in, Answer == "not_opted_in") :-
    retractall(discovery_hub:nomination_hit(_, _)),
    reg_hub_url(Hub),
    format(atom(Route), '~w/discovery/nominate', [Hub]),
    http_post(Route, form([url='http://localhost:3982']), Reply, [json_object(dict)]),
    atom_string(Reply.answer, Answer).

test(http_route_is_rate_limited, Answers == ["listed", "listed", "refused"]) :-
    retractall(discovery_hub:nomination_hit(_, _)),
    reg_hub_url(Hub),
    format(atom(Route), '~w/discovery/nominate', [Hub]),
    setup_call_cleanup(
        set_registration_options([nominations_per_window(2)]),
        findall(A,
                ( between(1, 3, _),
                  http_post(Route, json(_{url:"http://localhost:3981"}), R, [json_object(dict)]),
                  atom_string(R.answer, A) ),
                Answers),
        ( set_registration_options([nominations_per_window(10)]),
          retractall(discovery_hub:nomination_hit(_, _)) )).

test(forged_admission_without_the_token_is_ignored) :-
    reg_hub_url(Hub),
    discovery_hub:hub_context(_, _, Pid),
    reg_record('forged.example', 'https://forged.example', 1, 1, Node),
    message_queue_create(Q),
    send(Pid, admit(wrong_token, Node, queue(Q))),
    assertion(\+ thread_get_message(Q, _, [timeout(1)])),
    message_queue_destroy(Q),
    assertion(\+ rpc(Hub, node_id('forged.example'))).

:- end_tests(registration_integration).
