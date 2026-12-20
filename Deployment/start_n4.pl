:- use_module(admin_owners, [admin_owner_options/1]).
:- use_module(public_admission, [public_admission_options/1]).
:- use_module(library(settings)).
:- use_module(domain_origins, [demonstrator_domain_origins/1, demonstrator_transport_options/1]).
:- ['../load.pl'].
:- use_module(shared_db_paths, [
    common_shared_db_path/1,
    actor_common_shared_db_path/1,
    node_overlay_shared_db_path/2
]).
:- use_module(library(web_prolog/actor_api), [
    whereis_service/2
]).
:- use_module('../examples/services/linda_service.pl', [linda_client_file/1]).
:- use_module('../examples/services/node_resident_services.pl', [
    start_example_services/2
]).
:- use_module(library(web_prolog/node_runtime_state), [
    with_node_port_context/2,
    update_current_node_runtime/1
]).

:- dynamic start_n4_done/0.

:- initialization(start_n4).

start_n4 :-
    start_n4_done,
    !.
start_n4 :-
    linda_client_file(LindaClientPath),
    common_shared_db_path(CommonSharedDBPath),
    actor_common_shared_db_path(ActorCommonSharedDBPath),
    node_overlay_shared_db_path(n4, OverlaySharedDBPath),
    set_setting(http:public_host, 'n4.elfenbenstornet.se'),
    set_setting(http:public_port, 443),
    set_setting(http:public_scheme, https),
    set_setting(node_http_identity:anonymous_visitors, true),
    demonstrator_domain_origins(DomainOrigins),
    demonstrator_transport_options(PeerOptions),
    public_admission_options(AdmissionOptions),
    admin_owner_options(AdminOwnerOptions),
    append([AdmissionOptions, PeerOptions, AdminOwnerOptions], NodeOptions),
    node(3055, [
        sandbox(blacklist),
        profile(actor),
        actor_trace_peer('https://n3.elfenbenstornet.se'),
        auth(open),
        timeout(1),
        max_inflight_calls(3),
        max_sessions_per_principal(16),
        max_ws_actors_per_principal(16),
        max_term_text_bytes(32768),
        max_load_text_bytes(131072),
        max_ws_commands_per_window(400),
        ws_allowed_origins(DomainOrigins),
        description("Second SWI ACTOR node; pairs with N3 for cross-node messaging."),
        tutorial_sections([local_actor, toplevels, distributed_actor,
                           behaviours, statecharts]),
        load_uri_allowed_origins(DomainOrigins),
        load_shared_db_file(CommonSharedDBPath),
        load_shared_db_file(ActorCommonSharedDBPath),
        load_shared_db_file(LindaClientPath),
        load_shared_db_file(OverlaySharedDBPath) | NodeOptions
    ]),
    with_node_port_context(3055,
                           update_current_node_runtime(_{
                               ws_endpoint_overrides:[
                                   'https://n3.elfenbenstornet.se'-'ws://wp_n3:3053/ws',
                                   'https://n4.elfenbenstornet.se'-'ws://wp_n4:3055/ws',
                                   'https://n5.elfenbenstornet.se'-'ws://wp_n5:3060/ws'
                               ],
                               %  Per-tab anon principal -- see start_n3.pl
                               %  and node_auth.pl ws_principal/2.
                               anon_per_ws_connection:true
                           })),
    start_n4_service_bootstrap,
    assertz(start_n4_done).

start_n4_forever :-
    start_n4,
    thread_get_message(_).

start_n4_service_bootstrap :-
    thread_create(
        catch(
            with_node_port_context(3055, ensure_example_services_started),
            Error,
            print_message(error, Error)
        ),
        _,
        [detached(true)]
    ).

ensure_example_services_started :-
    ensure_example_services_started(20).

ensure_example_services_started(0) :-
    throw(error(resource_error(node_resident_services),
                context(start_n4/0,
                        'unable to register counter, pubsub_service and linda on n4'))).
ensure_example_services_started(AttemptsLeft) :-
    start_example_services(_CounterPid, _PubSubPid),
    (   example_services_ready
    ->  true
    ;   sleep(0.05),
        NextAttemptsLeft is AttemptsLeft - 1,
        ensure_example_services_started(NextAttemptsLeft)
    ).

example_services_ready :-
    whereis_service(counter, CounterPid),
    CounterPid \== undefined,
    whereis_service(pubsub_service, PubSubPid),
    PubSubPid \== undefined,
    whereis_service(linda, LindaPid),
    LindaPid \== undefined.
