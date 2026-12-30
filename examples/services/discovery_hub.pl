:- module(discovery_hub, [
    start_discovery_hub/1,        % +Port
    start_discovery_hub/2,        % +Port, -RegistryPid
    attach_discovery_hub/1,       % +Port
    attach_discovery_hub/2,       % +Port, -RegistryPid
    stop_discovery_hub/0,
    set_seed/1,                   % +ListOfSeedTerms
    load_seed_file/1,             % +File
    clear_seed/0,
    directory_source_file/1,      % -File
    seed_node/2,                  % ?Id, ?Url
    nominate/2,                   % +Url, -Answer
    nominate/3,                   % +Url, +Options, -Answer
    register_admin/2,             % +Command, -Reply (owner only)
    deregister_node/1,            % +Id
    probe_node/1,                 % +Id
    node_exited/1,                % +Id
    block_host/1,                 % +Host
    unblock_host/1,               % +Host
    set_registration_options/1    % +Options
]).

/** <module> Discovery hub — the registry custodian (slice 1)

A node whose database holds a live register of the other nodes,
queryable through the same `/call` API every node already speaks
(see docs/DISCOVERY_HUB_PLAN.md).  This is owner-local bootstrap code,
the same shape as examples/services/node_resident_services.pl: it
starts an `actor`-profile node (n0) and runs a single registry service
alongside it.

Slice 1 is probe-only: the custodian holds the records and a 30s
heartbeat; per sweep it fans out one transient prober per node that
fetches `/node_info`, reports the outcome back as a message, and dies.
The custodian folds results in and republishes a generation-buffered
read replica into the node's shared database, where the rules in
discovery_directory.pl turn it back into queryable relations.

  - The custodian (registry_actor/2) never blocks on the network.
  - A node never reports its own liveness; the hub *decides* status by
    probing (discovery_directory.pl derives it at read time).
  - The seed holds only addresses: which nodes to probe (id, url and an
    optional internal probe URL).  Everything a card shows about a node
    (implementation, version, description, profile, auth, capabilities)
    is harvested from that node's own /node_info, so the hub never
    publishes claims about a node that the node does not make itself.
    A node cannot move its id or url.

Usage (after `?- [load].`):

    ?- use_module('examples/services/discovery_hub.pl').
    ?- start_discovery_hub(3060).
    ?- rpc('http://localhost:3060', node_record(n0, R)).

Reconfigure the seed before starting with set_seed/1 (handy for tests
that probe locally-started nodes instead of the public deployment).

Slice 3 (plan §5.1) adds open self-registration by node opt-in: anyone
may nominate an address (nominate/2, or `POST /discovery/nominate`), and
the hub lists the node only if that address's own /node_info names this
hub in `discovery_hubs` and reports the nominated `self_url`, and the
address answers /call.  Registered nodes form their own tier, get
hub-derived ids, and leave when they withdraw the opt-in or stay down
for 7 days.

A local hub (docs/LOCAL_WEB_PLAN.md §3.3) admits nodes on this machine
only: set_registration_options([allow_unsafe_addresses(loopback)]) makes
the hub accept http and https addresses that resolve to loopback and
nothing else, and the hub then publishes hub_scope(local) in its
directory, so the hub page shows a network of local nodes in place of
the globe.  The local web's launcher (local_web_launcher.pl), which
starts the nodes it nominates, may name them (nominate/3), ask for a
probe at once (probe_node/1), and report that a node's process exited
(node_exited/1): a launcher-observed status beside the hub's probes.
*/

:- use_module(library(web_prolog)).
:- use_module(library(http/http_open)).
:- use_module(library(http/json)).
:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(uri)).
:- use_module(library(uuid), [uuid/1]).
:- use_module(library(socket)).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/http_json)).
:- use_module(library(http/http_client)).

:- dynamic seed_node/2.            % Id, public URL
:- dynamic seed_probe_url/2.        % Id, internal probe URL (optional)
:- dynamic seed_location/4.         % Id, Lat, Lng, Place (optional)
:- dynamic seed_configured/0.       % set_seed/1 or load_seed_file/1 ran
:- dynamic hub_context/3.           % SharedModule, HubUrl, RegistryPid
:- dynamic control_token/1.         % capability for mutating messages
:- dynamic registration_option/2.   % Key, Value (set_registration_options/1)
:- dynamic blocked_host_fact/1.     % Host (lower case)
:- dynamic nomination_hit/2.        % ClientKey, Time (rate limiting)

:- http_handler(root(discovery/nominate), nominate_handler,
                [ methods([post, options]), id(discovery_nominate) ]).


                /*******************************
                *           BOOTSTRAP          *
                *******************************/

%!  start_discovery_hub(+Port) is det.
%!  start_discovery_hub(+Port, -RegistryPid) is det.
%
%   Start n0 as an `actor` node serving discovery_directory.pl as its
%   shared database, then spawn and register the registry custodian.
%   If no seed has been configured, install the default public seed.

start_discovery_hub(Port) :-
    start_discovery_hub(Port, _RegistryPid).

start_discovery_hub(Port, RegistryPid) :-
    directory_source_file(File),
    node(Port, [profile(actor), load_shared_db_file(File)]),
    attach_discovery_hub(Port, RegistryPid).

%!  attach_discovery_hub(+Port) is det.
%!  attach_discovery_hub(+Port, -RegistryPid) is det.
%
%   Attach the registry custodian to a node that is *already running*
%   on Port and already serves discovery_directory.pl as its shared
%   database (e.g. one booted by Deployment/start_node.pl with the
%   discovery-hub mode on).  This is the deployment entry point;
%   start_discovery_hub/2 is start-the-node-too convenience for
%   interactive use.

attach_discovery_hub(Port) :-
    attach_discovery_hub(Port, _RegistryPid).

attach_discovery_hub(Port, RegistryPid) :-
    node:with_node_port_context(Port, node:current_shared_db_module(SharedModule)),
    hub_self_url(Port, SelfUrl),
    ensure_seed(SelfUrl),
    findall(Node0, seed_to_node(Node0), Nodes0),
    maplist(localize_probe_url(Port), Nodes0, Nodes),
    new_control_token(Token),
    State = hub{module:SharedModule, gen:0, nodes:Nodes, hub_url:SelfUrl, token:Token},
    stop_registry_service,
    spawn(registry_boot(State), RegistryPid, [link(false)]),
    register_service(registry, RegistryPid),
    retractall(hub_context(_, _, _)),
    canonical_url(SelfUrl, HubUrl),
    assertz(hub_context(SharedModule, HubUrl, RegistryPid)),
    publish_scope.

%!  localize_probe_url(+Port, +Node0, -Node) is det.
%
%   The hub cannot in general reach its own advertised public URL from
%   inside itself (a reverse proxy / NAT rarely hairpins), so n0's
%   self-probe must target localhost on the bind port — independent of
%   the public URL it *advertises* in its card.  This keeps the displayed
%   `url` public while making the liveness probe actually succeed.

localize_probe_url(Port, Node0, Node) :-
    (   Node0.id == n0
    ->  format(atom(LocalUrl), 'http://localhost:~w', [Port]),
        Node = Node0.put(probe_url, LocalUrl)
    ;   Node = Node0
    ).

%!  stop_discovery_hub is det.
%
%   Stop the registry custodian and unregister the service.  The node
%   itself (the HTTP server) is left running; stop it with
%   http_stop_server/2 if you want the port back.

stop_discovery_hub :-
    stop_registry_service,
    retractall(hub_context(_, _, _)),
    retractall(control_token(_)).

%   The custodian is stopped through the pid recorded at attach time as
%   well as through the service name: outside the node's request context
%   the name may not resolve, and a custodian left running would keep
%   publishing into the shared database.
stop_registry_service :-
    forall(hub_context(_, _, Pid), stop_custodian(Pid)),
    (   catch(whereis_service(registry, Pid), _, fail),
        Pid \== undefined
    ->  stop_custodian(Pid)
    ;   true
    ),
    catch(unregister_service(registry), _, true).

stop_custodian(Pid) :-
    catch(Pid ! stop, _, true),
    catch(exit(Pid, kill), _, true).

directory_source_file(File) :-
    module_property(discovery_hub, file(Self)),
    file_directory_name(Self, Dir),
    directory_file_path(Dir, 'discovery_directory.pl', File).

hub_self_url(Port, Url) :-
    (   catch(node:with_node_port_context(Port, self_node_url(Url0)), _, fail),
        Url0 \== ''
    ->  Url = Url0
    ;   format(atom(Url), 'http://localhost:~w', [Port])
    ).


                /*******************************
                *             SEED             *
                *******************************/

%!  set_seed(+SeedTerms) is det.
%!  clear_seed is det.
%
%   Replace the seed.  Each term is seed_node(Id, Url) or
%   seed_probe_url(Id, ProbeUrl).  n0 (the hub's own card) is supplied
%   automatically at start if absent, so a seed need only list the
%   peers.  A configured seed with no peers (set_seed([]) or a seed file
%   without seed_node/2 facts) lists the hub alone, as a local hub does;
%   only a hub whose seed was never configured gets the default seed.

set_seed(SeedTerms) :-
    clear_seed,
    assertz(seed_configured),
    forall(member(Term, SeedTerms), assert_seed_term(Term)).

%!  load_seed_file(+File) is det.
%
%   Replace the seed from a plain Prolog file holding `seed_node/2.`
%   facts and, optionally, `seed_probe_url/2.` facts — the latter give a
%   node an *internal* probe address distinct from its public display
%   URL (e.g. a co-located node reached as `http://n5:3060` over the
%   container network rather than hairpinning to its public name).  n0 is
%   still supplied automatically at start if the file does not name it.
%
%   Older seeds may still hold seed_node/5 (with hub-written prose) and
%   seed_implementation/2.  They load, but the prose and labels are
%   dropped with a warning: those facts now come from the nodes.

load_seed_file(File) :-
    read_seed_terms(File, Terms),
    clear_seed,
    assertz(seed_configured),
    forall(member(Term, Terms), assert_seed_term(Term)).

%   Seed files are UTF-8 whatever the locale (a container often has none),
%   so place names such as Skärhamn survive.
read_seed_terms(File, Terms) :-
    setup_call_cleanup(
        open(File, read, Stream, [encoding(utf8)]),
        read_seed_stream(Stream, Terms),
        close(Stream)).

read_seed_stream(Stream, Terms) :-
    read_term(Stream, Term, []),
    (   Term == end_of_file
    ->  Terms = []
    ;   valid_seed_term(Term)
    ->  Terms = [Term|Rest],
        read_seed_stream(Stream, Rest)
    ;   throw(error(type_error(seed_term, Term), _))
    ).

valid_seed_term(seed_node(_, _)).
valid_seed_term(seed_probe_url(_, _)).
valid_seed_term(seed_location(_, _, _, _)).
valid_seed_term(seed_node(_, _, _, _, _)).      % legacy, prose dropped
valid_seed_term(seed_implementation(_, _)).     % legacy, ignored

assert_seed_term(seed_node(Id, Url)) :-
    !,
    assertz(seed_node(Id, Url)).
assert_seed_term(seed_probe_url(Id, Url)) :-
    !,
    assertz(seed_probe_url(Id, Url)).
assert_seed_term(seed_location(Id, Lat, Lng, Place)) :-
    !,
    must_be(number, Lat), must_be(number, Lng),
    assertz(seed_location(Id, Lat, Lng, Place)).
assert_seed_term(seed_node(Id, Url, _Desc, _SharedDb, _Note)) :-
    !,
    legacy_seed_warning(seed_node/5),
    assertz(seed_node(Id, Url)).
assert_seed_term(seed_implementation(_, _)) :-
    !,
    legacy_seed_warning(seed_implementation/2).
assert_seed_term(Term) :-
    throw(error(type_error(seed_term, Term), _)).

legacy_seed_warning(PI) :-
    print_message(warning,
                  format("discovery seed: ~w is obsolete; only the id and \c
                          url are used (descriptions and labels now come \c
                          from each node's /node_info)", [PI])).

clear_seed :-
    retractall(seed_configured),
    retractall(seed_node(_, _)),
    retractall(seed_probe_url(_, _)),
    retractall(seed_location(_, _, _, _)).

%!  ensure_seed(+SelfUrl) is det.
%
%   If the operator configured no seed, install the default public one.
%   Always make sure n0 itself appears (self-referential and honest,
%   plan §7); if the configured seed already names n0, respect it.

ensure_seed(SelfUrl) :-
    (   ( seed_node(_, _) ; seed_configured )
    ->  true
    ;   default_seed
    ),
    (   seed_node(n0, _)
    ->  true
    ;   assertz(seed_node(n0, SelfUrl))
    ).

%!  default_seed is det.
%
%   The public demonstrator nodes.  Override with set_seed/1 or a seed
%   file for a local demo or test.

default_seed :-
    forall(member(Id-Url,
                  [ n1-'https://n1.elfenbenstornet.se',
                    n2-'https://n2.elfenbenstornet.se',
                    n3-'https://n3.elfenbenstornet.se',
                    n4-'https://n4.elfenbenstornet.se'
                  ]),
           assertz(seed_node(Id, Url))).

%!  seed_to_node(-Node) is nondet.
%
%   Lift a seed term to the in-actor record dict.  Everything the node
%   reports about itself starts empty or `unknown`, and the observed tier
%   starts zeroed; both fill in once the node is probed.

seed_to_node(Node) :-
    seed_node(Id, Url),
    ( seed_probe_url(Id, ProbeUrl) -> true ; ProbeUrl = Url ),
    (   seed_location(Id, Lat, Lng, Place0)
    ->  format(string(Place), "~w", [Place0]),
        SeedLocation = loc{lat:Lat, lng:Lng, place:Place}
    ;   SeedLocation = none
    ),
    Node = node{
        id: Id,
        tier: curated,
        seed_location: SeedLocation,
        location: SeedLocation,
        url: Url,
        probe_url: ProbeUrl,    % internal probe target if seeded, else url;
                                % n0 is further localized (localize_probe_url/3)
        implementation: '',
        description: "",
        profile: unknown,
        auth: unknown,
        version: "",
        services: [],
        provides: [],
        self_contained: unknown,
        maintenance: false,
        last_seen: 0,
        last_error: 0,
        latency_ms: 0
    }.


                /*******************************
                *      REGISTRY CUSTODIAN      *
                *******************************/

%!  registry_boot(+State) is det.
%
%   Publish the seed replica (every node `down` until first probed),
%   kick off an immediate sweep, then enter the custodian loop.

registry_boot(State0) :-
    publish_replica(State0, State1),
    get_time(Now),
    Deadline is Now + 30,
    do_sweep(State1),
    registry_actor(State1, Deadline).

%!  registry_actor(+State, +Deadline) is det.
%
%   The custodian: holds the records, folds in probe results, and lets
%   an absolute deadline drive the 30s sweep. It does no IO — every
%   network fetch lives in a throwaway prober — so a slow node ties up
%   only its own prober, never the custodian.
%
%   receive/2 does not loop: each path must carry its own continuation
%   by recursing, and the on_timeout goal is the tail (plan §3.2).  The
%   clauses are qualified with this module so that the on_timeout goal
%   and the clause bodies resolve here and not in `actors`.

registry_actor(StateIn, Deadline0) :-
    get_time(Now),
    sweep_schedule(Now, Deadline0, Sweep, Deadline, Wait),
    (   Sweep == true
    ->  evict_stale(StateIn, State0),
        do_sweep(State0)
    ;   State0 = StateIn
    ),
    receive(discovery_hub:{
        probe_result(Id, Outcome) ->
            apply_probe(Id, Outcome, State0, State1),
            publish_replica(State1, State2),
            registry_actor(State2, Deadline) ;

        admit(Token, Node, Reply) ->
            (   get_dict(token, State0, Expected), Token == Expected
            ->  admit_node(Node, State0, State1, Answer),
                ( State1 == State0 -> State2 = State1 ; publish_replica(State1, State2) ),
                reply(Reply, Answer)
            ;   State2 = State0
            ),
            registry_actor(State2, Deadline) ;

        manage(Token, Command, Reply) ->
            (   get_dict(token, State0, Expected), Token == Expected
            ->  manage_register(Command, State0, State1, Answer),
                ( State1 == State0 -> State2 = State1 ; publish_replica(State1, State2) ),
                reply(Reply, Answer)
            ;   State2 = State0
            ),
            registry_actor(State2, Deadline) ;

        deregister(Token, Id, Reply) ->
            (   get_dict(token, State0, Expected), Token == Expected
            ->  remove_registered(Id, State0, State1, Answer),
                ( State1 == State0 -> State2 = State1 ; publish_replica(State1, State2) ),
                reply(Reply, Answer)
            ;   State2 = State0
            ),
            registry_actor(State2, Deadline) ;

        probe(Token, Id, Reply) ->
            (   get_dict(token, State0, Expected), Token == Expected
            ->  probe_listed(Id, State0, Answer),
                reply(Reply, Answer)
            ;   true
            ),
            registry_actor(State0, Deadline) ;

        exited(Token, Id, Reply) ->
            (   get_dict(token, State0, Expected), Token == Expected
            ->  mark_exited(Id, State0, State1, Answer),
                ( State1 == State0 -> State2 = State1 ; publish_replica(State1, State2) ),
                reply(Reply, Answer)
            ;   State2 = State0
            ),
            registry_actor(State2, Deadline) ;

        nodes(From) ->
            From ! nodes(State0.nodes),
            registry_actor(State0, Deadline) ;

        stop ->
            true
    }, [
        timeout(Wait),
        on_timeout(registry_actor(State0, Deadline))
    ]).

% Check before receiving as well as on timeout: a busy mailbox must not
% starve sweeps. If delayed, skip missed ticks rather than burst probes.
sweep_schedule(Now, Deadline0, Sweep, Deadline, Wait) :-
    ( Now >= Deadline0
    -> Sweep = true,
       Deadline is Deadline0 + (floor((Now - Deadline0) / 30) + 1) * 30
    ;  Sweep = false,
       Deadline = Deadline0
    ),
    Wait is max(0, Deadline - Now).


                /*******************************
                *            PROBING           *
                *******************************/

%!  do_sweep(+State) is det.
%
%   Fan out one transient, unlinked prober per node.  Each fetches
%   /node_info and reports back into the custodian's mailbox, then dies.

do_sweep(State) :-
    self(Me),
    forall(member(Node, State.nodes),
           ( node_tier(Node, Tier),
             spawn(probe_one(Node.id, Tier, Node.probe_url, Me), _Pid, [link(false)]) )).

%   A registered node's address is checked again on every probe, so a
%   name that later resolves to a private address stops being fetched.
probe_one(Id, Tier, Url, Registry) :-
    (   ( Tier == registered -> address_is_safe(Url) ; true ),
        catch(fetch_info(Url, Info, LatencyMs), _, fail)
    ->  Registry ! probe_result(Id, ok(Info, LatencyMs))
    ;   Registry ! probe_result(Id, error)
    ).

%!  fetch_info(+Url, -Info, -LatencyMs) is semidet.
%
%   The one blocking call, isolated in a prober: GET <Url>/node_info as
%   JSON and time it.

fetch_info(Url, Info, LatencyMs) :-
    node_info_url(Url, InfoUrl),
    get_time(T0),
    setup_call_cleanup(
        http_open(InfoUrl, Stream,
                  [ request_header('Accept'='application/json'),
                    timeout(5),
                    max_redirect(0)
                  ]),
        read_limited_json(Stream, Info0),
        close(Stream)),
    get_time(T1),
    LatencyMs is integer((T1 - T0) * 1000),
    readiness_maintenance(Url, Maintenance),
    Info = Info0.put(maintenance, Maintenance).

%   /node_info is read with a size bound (64 KB), so a hostile address
%   cannot make a prober hold an unbounded document.
read_limited_json(Stream, Dict) :-
    read_string(Stream, 65537, String),
    string_length(String, Length),
    Length =< 65536,
    setup_call_cleanup(
        open_string(String, In),
        json_read_dict(In, Dict),
        close(In)),
    is_dict(Dict).

node_info_url(Url, InfoUrl) :-
    atom_string(Url, S),
    ( string_concat(Base, "/", S) -> true ; Base = S ),
    atomic_list_concat([Base, '/node_info'], InfoUrl).

readiness_maintenance(Url, Maintenance) :-
    readyz_url(Url, ReadyUrl),
    (   catch(http_status(ReadyUrl, Status), _, fail)
    ->  ( Status =:= 503 -> Maintenance = true ; Maintenance = false )
    ;   Maintenance = false
    ).

readyz_url(Url, ReadyUrl) :-
    atom_string(Url, S),
    ( string_concat(Base, "/", S) -> true ; Base = S ),
    atomic_list_concat([Base, '/readyz'], ReadyUrl).

http_status(URL, Status) :-
    setup_call_cleanup(
        http_open(URL, Stream,
                  [ request_header('Accept'='application/json'),
                    status_code(Status),
                    timeout(5),
                    max_redirect(0)
                  ]),
        read_string(Stream, _, _),
        close(Stream)).


                /*******************************
                *         FOLD / REPLICA       *
                *******************************/

%!  apply_probe(+Id, +Outcome, +State0, -State) is det.
%
%   ok(Info,L): overwrite everything the node reports about itself and
%   stamp the observed tier (last_seen := now, latency_ms := L); leave
%   id and url untouched.  error: stamp last_error := now only —
%   crucially *not* last_seen, so aging can notice the node went quiet
%   (plan §3.3).  The last reported self-description is kept while a
%   node is unreachable.

apply_probe(Id, Outcome, State0, State) :-
    now(Now),
    (   withdrawn(Id, Outcome, State0)
    ->  exclude(has_id(Id), State0.nodes, Nodes)
    ;   maplist(update_matching(Id, Outcome, Now), State0.nodes, Nodes)
    ),
    State = State0.put(nodes, Nodes).

%   A registered node leaves at the first successful probe whose
%   /node_info no longer asks this hub to list it at this address.
withdrawn(Id, ok(Info, _), State) :-
    member(Node, State.nodes),
    Node.id == Id,
    !,
    node_tier(Node, registered),
    \+ opted_in(Node.url, Info, State.hub_url).

has_id(Id, Node) :- Node.id == Id.

update_matching(Id, Outcome, Now, Node0, Node) :-
    (   Node0.id == Id
    ->  apply_outcome(Outcome, Now, Node0, Node)
    ;   Node = Node0
    ).

apply_outcome(ok(Info, LatencyMs), Now, Node0, Node) :-
    info_field(profile, Info, Profile),
    info_field(auth, Info, Auth),
    info_list(services, Info, Services),
    info_list(provides, Info, Provides),
    info_bool(self_contained, Info, SelfContained),
    info_bool(maintenance, Info, Maintenance),
    info_text(implementation, Info, 40, ImplementationText),
    atom_string(Implementation, ImplementationText),
    info_text(version, Info, 40, Version),
    info_text(description, Info, 160, Description),
    ( get_dict(seed_location, Node0, SeedLocation) -> true ; SeedLocation = none ),
    info_location(Info, SeedLocation, Location),
    Node = Node0.put(_{
        location: Location,
        implementation: Implementation,
        version: Version,
        description: Description,
        profile: Profile,
        auth: Auth,
        services: Services,
        provides: Provides,
        self_contained: SelfContained,
        maintenance: Maintenance,
        last_seen: Now,
        latency_ms: LatencyMs
    }).
apply_outcome(error, Now, Node0, Node) :-
    Node = Node0.put(last_error, Now).

info_field(Key, Info, Value) :-
    (   get_dict(Key, Info, Raw)
    ->  to_atom(Raw, Value)
    ;   Value = unknown
    ).

%!  info_list(+Key, +Info, -List) is det.
%
%   Harvest a self-reported capability array (services / provides) from
%   the probed node's /node_info into a list of atoms; absent ⇒ [].
info_list(Key, Info, List) :-
    (   get_dict(Key, Info, Raw),
        is_list(Raw)
    ->  maplist(to_atom, Raw, List)
    ;   List = []
    ).

%!  info_bool(+Key, +Info, -Value) is det.
%
%   Harvest a self-reported boolean (e.g. self_contained) as true/false;
%   absent or unrecognised ⇒ unknown.  json_read_dict may surface JSON
%   booleans as true/false or @(true)/@(false).
info_bool(Key, Info, Value) :-
    (   get_dict(Key, Info, Raw)
    ->  (   ( Raw == true ; Raw == @(true) )  -> Value = true
        ;   ( Raw == false ; Raw == @(false) ) -> Value = false
        ;   Value = unknown
        )
    ;   Value = unknown
    ).

%!  info_text(+Key, +Info, +MaxLength, -Text) is det.
%
%   Harvest a short self-reported text (implementation, version,
%   description) as a string with whitespace collapsed, cut to MaxLength
%   characters so one node cannot distort the directory layout; absent or
%   non-text ⇒ "".
info_text(Key, Info, MaxLength, Text) :-
    (   get_dict(Key, Info, Raw),
        ( string(Raw) ; atom(Raw), Raw \== null ; number(Raw) )
    ->  format(string(Raw1), "~w", [Raw]),
        split_string(Raw1, " \t\r\n", " \t\r\n", Words0),
        exclude(==(""), Words0, Words),
        atomic_list_concat(Words, ' ', Joined),
        atom_string(Joined, Text0),
        string_length(Text0, Length),
        (   Length =< MaxLength
        ->  Text = Text0
        ;   Cut is MaxLength - 1,
            sub_string(Text0, 0, Cut, _, Head),
            string_concat(Head, "…", Text)
        )
    ;   Text = ""
    ).

%!  info_location(+Info, +Fallback, -Location) is det.
%
%   The node's self-reported `location` ({lat, lng, place}), when it is
%   well formed and in range; otherwise the seed's location, if any.
info_location(Info, Fallback, Location) :-
    (   get_dict(location, Info, Loc),
        is_dict(Loc),
        get_dict(lat, Loc, Lat), number(Lat), Lat >= -90, Lat =< 90,
        get_dict(lng, Loc, Lng), number(Lng), Lng >= -180, Lng =< 180
    ->  info_text(place, Loc, 80, Place),
        Location = loc{lat:Lat, lng:Lng, place:Place}
    ;   Location = Fallback
    ).

to_atom(A, A) :- atom(A), !.
to_atom(S, A) :- ( atom_string(A, S) -> true ; term_to_atom(A, S) ).

now(Now) :-
    get_time(F),
    Now is integer(F).

%!  publish_replica(+State0, -State) is det.
%
%   Republish the read replica into the shared module behind a
%   generation pointer (plan §3.4).  Build the new generation fully,
%   flip current_gen/1 (asserting the new pointer *before* retracting
%   the old), then GC — but keep Gen-1 intact for any straggling reader
%   that committed to it, so GC is one generation behind and the scheme
%   is lock-free and semantics-independent.

publish_replica(State0, State) :-
    Module = State0.module,
    Gen is State0.gen + 1,
    forall(member(Node, State0.nodes),
           ( published_record(Node, Rec),
             assertz(Module:node_record_gen(Gen, Node.id, Rec)) )),
    findall(P, ( Module:current_gen(P), P \== Gen ), Stale),
    assertz(Module:current_gen(Gen)),
    forall(member(P, Stale), retract(Module:current_gen(P))),
    GcBefore is Gen - 1,
    findall(Old, ( Module:node_record_gen(Old, _, _), Old < GcBefore ), Olds0),
    sort(Olds0, Olds),
    forall(member(Old, Olds), retractall(Module:node_record_gen(Old, _, _))),
    State = State0.put(gen, Gen).

%!  published_record(+Node, -Record) is det.
%
%   The public wire record drops the internal probe_url: it is an
%   addressing detail of how the hub reaches a node, not part of the
%   advertised directory entry.

published_record(Node, Record) :-
    ( del_dict(probe_url, Node, _, R1) -> true ; R1 = Node ),
    ( del_dict(seed_location, R1, _, R2) -> true ; R2 = R1 ),
    ( del_dict(registration_id, R2, _, Record) -> true ; Record = R2 ).


                /*******************************
                *   OPEN SELF-REGISTRATION     *
                *******************************/

%   Plan §5.1.  Anyone may nominate an address; a nomination never
%   changes the register by itself.  The hub fetches the address's own
%   /node_info and lists the node only if it reports the nominated
%   self_url, names this hub in discovery_hubs, and the address answers
%   /call in the Web Prolog format.  The check runs in the caller's
%   thread (an HTTP worker or an owner's toplevel); only the final
%   admission goes to the custodian, which stays the single writer.

node_tier(Node, Tier) :-
    ( get_dict(tier, Node, Tier0) -> Tier = Tier0 ; Tier = curated ).

%!  set_registration_options(+Options) is det.
%
%   Override the registration defaults.  Options:
%     - max_registered(N): cap on registered nodes (200)
%     - evict_after(Seconds): remove a registered node down this long (7 days)
%     - nominations_per_window(N), nomination_window(Seconds): rate limit
%       per client (10 per 600 s)
%     - allow_unsafe_addresses(Value): false (the default) admits only
%       https addresses that resolve to public machines; true also
%       accepts http and private or loopback addresses (only for local
%       tests and demos); loopback accepts http and https addresses that
%       resolve to loopback and nothing else, which makes this a local
%       hub (hub_scope/1)

set_registration_options(Options) :-
    must_be(list, Options),
    forall(member(Opt, Options),
           ( Opt =.. [Key, Value],
             registration_default(Key, _)
           ->  registration_value(Key, Value),
               retractall(registration_option(Key, _)),
               assertz(registration_option(Key, Value))
           ;   throw(error(domain_error(registration_option, Opt), _))
           )),
    publish_scope.

registration_value(allow_unsafe_addresses, Value) :-
    !,
    (   atom(Value), memberchk(Value, [true, false, loopback])
    ->  true
    ;   throw(error(domain_error(oneof([true, false, loopback]), Value), _))
    ).
registration_value(_, _).

%!  hub_scope(-Scope) is det.
%
%   `local` for a hub that admits loopback addresses only (a local
%   Prolog Web on one machine), else `public`.  Published into the
%   directory as hub_scope/1, so clients ask the hub which it is.  Not
%   exported: the directory's hub_scope/1 is the one clients query.
hub_scope(local) :-
    reg_option(allow_unsafe_addresses, loopback),
    !.
hub_scope(public).

publish_scope :-
    (   hub_context(Module, _, _)
    ->  hub_scope(Scope),
        retractall(Module:hub_scope_fact(_)),
        assertz(Module:hub_scope_fact(Scope))
    ;   true
    ).

registration_default(max_registered, 200).
registration_default(evict_after, 604800).
registration_default(nominations_per_window, 10).
registration_default(nomination_window, 600).
registration_default(allow_unsafe_addresses, false).

reg_option(Key, Value) :-
    (   registration_option(Key, Value0)
    ->  Value = Value0
    ;   registration_default(Key, Value)
    ).

%!  nominate(+Url, -Answer) is det.
%!  nominate(+Url, +Options, -Answer) is det.
%
%   Ask the hub to list the node at Url.  Answer is one of listed(Id),
%   not_opted_in, self_url_mismatch(Reported), unreachable(Reason) or
%   refused(Reason) (plan §5.1).  Options, for owner-local code only
%   (never the HTTP route): id(Name) lists the node under Name, a
%   lower-case name that is not of the nN shape, in place of the
%   host:port id the hub would derive.  The opt-in checks are the same.

nominate(Url0, Answer) :-
    nominate(Url0, [], Answer).

nominate(Url0, Options, Answer) :-
    catch(nominate_(Url0, Options, Answer0), E,
          ( print_message(warning, E), Answer0 = refused(internal_error) )),
    Answer = Answer0.

nominate_(Url0, Options, Answer) :-
    (   \+ hub_context(_, _, _)
    ->  Answer = refused(hub_not_running)
    ;   option_id(Options, IdOption), IdOption == bad
    ->  Answer = refused(bad_id)
    ;   canonical_url(Url0, Url)
    ->  nominate_address(Url, Options, Answer)
    ;   Answer = refused(bad_address)
    ).

option_id(Options, Id) :-
    (   memberchk(id(Id0), Options)
    ->  ( node_name(Id0), \+ reserved_id(Id0) -> Id = Id0 ; Id = bad )
    ;   Id = none
    ).

%!  node_name(@Name) is semidet.
%
%   A node name a launcher may give: a lower-case letter, then at most
%   31 lower-case letters, digits, `_` or `-`.
node_name(Name) :-
    atom(Name),
    atom_codes(Name, [C|Cs]),
    code_type(C, lower),
    length(Cs, L), L =< 31,
    forall(member(D, Cs), ( code_type(D, lower) ; code_type(D, digit) ; memberchk(D, `_-`) )),
    forall(member(D, [C|Cs]), D < 128).

nominate_address(Url, Options, Answer) :-
    (   url_host(Url, Host), blocked_host(Host)
    ->  Answer = refused(blocked)
    ;   address_check(Url, Check), Check \== safe
    ->  ( Check == unresolved -> Answer = unreachable(cannot_resolve) ; Answer = refused(unsafe_address) )
    ;   listed_id(Url, Id)
    ->  Answer = listed(Id)
    ;   catch(fetch_info(Url, Info, LatencyMs), _, fail)
    ->  check_opt_in(Url, Info, LatencyMs, Options, Answer)
    ;   Answer = unreachable(no_node_info)
    ).

check_opt_in(Url, Info, LatencyMs, Options, Answer) :-
    hub_context(_, HubUrl, _),
    admission_answer(Url, Info, HubUrl, Pending),
    (   Pending \== ok
    ->  Answer = Pending
    ;   \+ answers_call(Url)
    ->  Answer = unreachable(no_call_endpoint)
    ;   registered_node(Url, Info, LatencyMs, Node0),
        option_id(Options, IdOption),
        ( IdOption == none -> Node = Node0 ; Node = Node0.put(id, IdOption) ),
        registry_request(admit, Node, Answer)
    ).

%   The opt-in itself, as an answer: ok when the node may be admitted.
admission_answer(Url, Info, HubUrl, Answer) :-
    (   get_dict(self_url, Info, Reported0),
        canonical_url(Reported0, Reported)
    ->  (   Reported \== Url
        ->  Answer = self_url_mismatch(Reported)
        ;   lists_hub(Info, HubUrl)
        ->  Answer = ok
        ;   Answer = not_opted_in
        )
    ;   Answer = self_url_mismatch('')
    ).

opted_in(Url, Info, HubUrl0) :-
    canonical_url(HubUrl0, HubUrl),
    admission_answer(Url, Info, HubUrl, ok).

lists_hub(Info, HubUrl) :-
    get_dict(discovery_hubs, Info, Hubs),
    is_list(Hubs),
    member(Hub0, Hubs),
    canonical_url(Hub0, HubUrl),
    !.

%   The address speaks the Web Prolog /call protocol: a JSON reply with a
%   `type` field.  A RELATION node may refuse the goal `true`; a refusal in
%   the protocol's own format still counts.
answers_call(Url) :-
    atom_string(Url, S),
    format(atom(CallUrl), '~w/call?goal=true&template=true&format=json', [S]),
    catch(setup_call_cleanup(
              http_open(CallUrl, Stream,
                        [ request_header('Accept'='application/json'),
                          timeout(5), max_redirect(0),
                          status_code(_)
                        ]),
              read_limited_json(Stream, Reply),
              close(Stream)),
          _, fail),
    get_dict(type, Reply, Type),
    memberchk(Type, ["success", "failure", "error", success, failure, error]).

%!  registered_node(+Url, +Info, +LatencyMs, -Node) is det.
%
%   A fresh record for a node admitted by opt-in: no seed tier, a
%   hub-derived id, and the first probe already applied.
registered_node(Url, Info, LatencyMs, Node) :-
    now(Now),
    url_default_id(Url, Id),
    uuid(Registration),
    Node0 = node{
        registration_id: Registration,
        id: Id,
        tier: registered,
        url: Url,
        probe_url: Url,
        seed_location: none,
        location: none,
        registered_at: Now,
        implementation: '',
        description: "",
        profile: unknown,
        auth: unknown,
        version: "",
        services: [],
        provides: [],
        self_contained: unknown,
        maintenance: false,
        last_seen: 0,
        last_error: 0,
        latency_ms: 0
    },
    apply_outcome(ok(Info.put(maintenance, false), LatencyMs), Now, Node0, Node).

%   Ids come from the host (plus the port when one is given); names of
%   the nN shape stay reserved for the curated seed.
url_default_id(Url, Id) :-
    uri_components(Url, uri_components(_, Authority, _, _, _)),
    uri_authority_components(Authority, uri_authority(_, _, Host, Port)),
    (   var(Port) -> Id0 = Host ; format(atom(Id0), '~w:~w', [Host, Port]) ),
    (   reserved_id(Id0) -> atom_concat('node-', Id0, Id) ; Id = Id0 ).

reserved_id(Id) :-
    atom_codes(Id, [0'n|Digits]),
    Digits \== [],
    forall(member(D, Digits), code_type(D, digit)).

%!  canonical_url(+Url0, -Url) is semidet.
%
%   Scheme and host in lower case, no default port, no trailing slash,
%   no query or fragment.  Only http and https.
canonical_url(Url0, Url) :-
    atomic(Url0),
    atom_string(Url0, S0),
    split_string(S0, "", " \t\r\n", [S1]),
    S1 \== "",
    uri_components(S1, uri_components(Scheme0, Authority, Path0, _, _)),
    atom(Scheme0), nonvar(Authority),
    downcase_atom(Scheme0, Scheme),
    memberchk(Scheme, [http, https]),
    uri_authority_components(Authority, uri_authority(User, _, Host0, Port0)),
    var(User),
    atom(Host0), Host0 \== '',
    downcase_atom(Host0, Host),
    (   ( var(Port0) ; default_port(Scheme, Port0) )
    ->  Port = _
    ;   integer(Port0), Port0 > 0, Port0 < 65536, Port = Port0
    ),
    uri_authority_components(Authority1, uri_authority(_, _, Host, Port)),
    (   var(Path0) -> Path1 = '' ; Path1 = Path0 ),
    atom_string(Path1, PS),
    ( string_concat(PS1, "/", PS) -> true ; PS1 = PS ),
    atom_string(Path, PS1),
    uri_components(Url, uri_components(Scheme, Authority1, Path, _, _)).

default_port(http, 80).
default_port(https, 443).

url_host(Url, Host) :-
    uri_components(Url, uri_components(_, Authority, _, _, _)),
    uri_authority_components(Authority, uri_authority(_, _, Host, _)).

%!  address_is_safe(+Url) is semidet.
%
%   https only, and the host must resolve to a public address: never
%   loopback, private, link-local, carrier-grade NAT, multicast or
%   reserved ranges, and never an IPv6 literal.  allow_unsafe_addresses
%   lifts this for local tests (true), or turns it round for a local hub
%   (loopback: loopback addresses only, http allowed).  The check is repeated before every probe
%   of a registered node; a name that is re-pointed between the check and
%   the fetch is the remaining (narrow) window.
address_is_safe(Url) :-
    address_check(Url, safe).

%!  address_check(+Url, -Result) is det.
%
%   Result is `safe`, `unsafe` (not https, an IPv6 literal, or a
%   non-public address) or `unresolved` (the host name does not resolve
%   from the hub), so a nominator is told which of the two it is.
address_check(_Url, safe) :-
    reg_option(allow_unsafe_addresses, true),
    !.
address_check(Url, Result) :-
    reg_option(allow_unsafe_addresses, loopback),
    !,
    loopback_check(Url, Result).
address_check(Url, Result) :-
    (   uri_components(Url, uri_components(https, Authority, _, _, _)),
        uri_authority_components(Authority, uri_authority(_, _, Host, _)),
        \+ sub_atom(Host, _, _, _, ':')
    ->  resolve_all(Host, Addresses),
        (   Addresses == []
        ->  Result = unresolved
        ;   forall(member(A, Addresses), public_address(A))
        ->  Result = safe
        ;   Result = unsafe
        )
    ;   Result = unsafe
    ).

%   Every address the name resolves to, IPv4 and IPv6: all of them must
%   be public, since a connection may use any.  (tcp_host_to_address/2
%   cannot be used: in SWI-Prolog 11.0.0 it always fails for a name.)
resolve_all(Host, Addresses) :-
    findall(A,
            catch(( host_address(Host, Sock, [type(stream)]),
                    get_dict(address, Sock, A) ), _, fail),
            As0),
    sort(As0, Addresses).

%   A local hub's check: http or https, and every address the host
%   resolves to is loopback (127.0.0.0/8, ::1, or ::ffff:127.0.0.0/104).
loopback_check(Url, Result) :-
    (   uri_components(Url, uri_components(Scheme, Authority, _, _, _)),
        memberchk(Scheme, [http, https]),
        nonvar(Authority),
        uri_authority_components(Authority, uri_authority(_, _, Host, _)),
        atom(Host), Host \== ''
    ->  resolve_all(Host, Addresses),
        (   Addresses == []
        ->  Result = unresolved
        ;   forall(member(A, Addresses), loopback_address(A))
        ->  Result = safe
        ;   Result = unsafe
        )
    ;   Result = unsafe
    ).

loopback_address(ip(127, _, _, _)).
loopback_address(ip(0, 0, 0, 0, 0, 0, 0, 1)).
loopback_address(ip(0, 0, 0, 0, 0, 0xffff, G, _)) :- G >> 8 =:= 127.

public_address(ip(A, B, _, _)) :-
    !,
    \+ private_v4(A, B).
public_address(ip(A, B, C, D, E, F, G, H)) :-
    !,
    \+ private_v6(A, B, C, D, E, F, G, H).

%   IPv6: unspecified and loopback, IPv4-mapped (judged as IPv4),
%   unique-local fc00::/7, link-local fe80::/10, multicast ff00::/8,
%   and documentation 2001:db8::/32.
private_v6(0, 0, 0, 0, 0, 0, 0, L) :- L =< 1.
private_v6(0, 0, 0, 0, 0, 0xffff, G, _) :- A is G >> 8, B is G /\ 0xff, private_v4(A, B).
private_v6(A, _, _, _, _, _, _, _) :- A >= 0xfc00, A =< 0xfdff.
private_v6(A, _, _, _, _, _, _, _) :- A >= 0xfe80, A =< 0xfebf.
private_v6(A, _, _, _, _, _, _, _) :- A >= 0xff00.
private_v6(0x2001, 0x0db8, _, _, _, _, _, _).

private_v4(0, _).
private_v4(10, _).
private_v4(127, _).
private_v4(169, 254).
private_v4(172, B) :- B >= 16, B =< 31.
private_v4(192, 168).
private_v4(100, B) :- B >= 64, B =< 127.
private_v4(A, _) :- A >= 224.

%!  block_host(+Host) is det.
%!  unblock_host(+Host) is det.
%!  blocked_host(?Host) is nondet.
%
%   The owner's block list.  Blocking also removes any registered node
%   on that host.
block_host(Host0) :-
    downcase_atom(Host0, Host),
    ( blocked_host_fact(Host) -> true ; assertz(blocked_host_fact(Host)) ),
    forall(( listed_registered(Id, Url), url_host(Url, Host) ),
           deregister_node(Id)).

unblock_host(Host0) :-
    downcase_atom(Host0, Host),
    retractall(blocked_host_fact(Host)).

blocked_host(Host) :-
    blocked_host_fact(Host).

%!  register_admin(+Command, -Answer) is det.
%
%   Keep the comparison and action in the same custodian turn. A new
%   registration at the same address may reuse the old directory id.
register_admin(Command, Answer) :-
    (   Command == rows
    ->  registry_request(manage, rows, Answer)
    ;   Command = action(Action, Id, Registration),
        atom(Action), memberchk(Action, [probe, deregister]),
        atom(Id), atom(Registration)
    ->  registry_request(manage, Command, Answer)
    ;   Answer = refused(action)
    ).

manage_register(rows, State, State, rows(Rows)) :- !,
    maplist(admin_row(State.module), State.nodes, Rows).
manage_register(action(Action, Id, Registration), State0, State, Reply) :-
    (   member(N, State0.nodes), N.id == Id,
        registration_id(N, Registration)
    ->  ( Action == probe
        -> probe_listed(Id, State0, Reply), State = State0
        ;  Action == deregister
        -> remove_registered(Id, State0, State, Reply)
        ;  State = State0, Reply = refused(action) )
    ;   State = State0, Reply = stale
    ).

registration_id(N, Key) :-
    ( get_dict(registration_id, N, Value) -> Key = Value ; Key = curated ).

admin_row(Module, N, Row) :-
    node_tier(N, Tier),
    registration_id(N, Key),
    Module:record_with_status(N, StatusRecord),
    Row = json{id:N.id, url:N.url, tier:Tier, status:StatusRecord.status,
               lastSeen:N.last_seen, registration:Key}.

%!  deregister_node(+Id) is det.
%
%   Owner action: remove a registered node now.  Curated nodes are part
%   of the seed and are changed there instead.
deregister_node(Id) :-
    registry_request(deregister, Id, _).

%!  probe_node(+Id) is det.
%
%   Owner action: probe a listed node now rather than at the next sweep,
%   for example once a launcher has started it again.
probe_node(Id) :-
    registry_request(probe, Id, _).

%!  node_exited(+Id) is det.
%
%   Owner action for a launcher that runs the node as a process on this
%   machine: the process has exited.  The hub stamps exited_at, and the
%   directory shows the node as down at once rather than after the next
%   missed probes (docs/LOCAL_WEB_PLAN.md §3.4).  The next successful
%   probe makes it up again.
node_exited(Id) :-
    registry_request(exited, Id, _).

%   The current replica, read the way /call clients read it.
listed_id(Url, Id) :-
    hub_context(Module, _, _),
    Module:current_gen(Gen),
    !,
    Module:node_record_gen(Gen, Id, Rec),
    get_dict(url, Rec, Url0),
    canonical_url(Url0, Url),
    !.

listed_registered(Id, Url) :-
    hub_context(Module, _, _),
    Module:current_gen(Gen),
    !,
    Module:node_record_gen(Gen, Id, Rec),
    node_tier(Rec, registered),
    get_dict(url, Rec, Url).

%   Send a mutating request to the custodian with the capability token,
%   and wait for its answer on a private queue.
registry_request(Kind, Arg, Answer) :-
    (   hub_context(_, _, Pid), control_token(Token)
    ->  message_queue_create(Queue),
        Msg =.. [Kind, Token, Arg, queue(Queue)],
        call_cleanup(
            ( send(Pid, Msg),
              (   thread_get_message(Queue, answer(Answer0), [timeout(10)])
              ->  Answer = Answer0
              ;   Answer = refused(timeout)
              ) ),
            message_queue_destroy(Queue))
    ;   Answer = refused(hub_not_running)
    ).

reply(queue(Queue), Answer) :-
    catch(thread_send_message(Queue, answer(Answer)), _, true).

new_control_token(Token) :-
    retractall(control_token(_)),
    crypto_n_random_bytes_or_random(16, Bytes),
    hex_bytes(Hex, Bytes),
    atom_string(Token, Hex),
    assertz(control_token(Token)).

crypto_n_random_bytes_or_random(N, Bytes) :-
    (   catch(( use_module(library(crypto)), crypto_n_random_bytes(N, Bytes) ), _, fail)
    ->  true
    ;   length(Bytes, N), maplist([B]>>(B is random(256)), Bytes)
    ).

%   In the custodian: admit, unless the address is already listed or the
%   cap is reached.  An id clash gets a numeric suffix.
admit_node(Node0, State0, State, Answer) :-
    (   member(N, State0.nodes), N.url == Node0.url
    ->  State = State0, Answer = listed(N.id)
    ;   include([N]>>node_tier(N, registered), State0.nodes, Registered),
        length(Registered, Count),
        reg_option(max_registered, Max),
        Count >= Max
    ->  State = State0, Answer = refused(capacity)
    ;   unique_id(Node0.id, State0.nodes, 1, Id),
        Node = Node0.put(id, Id),
        append(State0.nodes, [Node], Nodes),
        State = State0.put(nodes, Nodes),
        Answer = listed(Id)
    ).

unique_id(Base, Nodes, K, Id) :-
    ( K =:= 1 -> Try = Base ; format(atom(Try), '~w-~w', [Base, K]) ),
    (   memberchk(Try, [n0]) ; member(N, Nodes), N.id == Try
    ->  K1 is K + 1, unique_id(Base, Nodes, K1, Id)
    ;   Id = Try
    ).

%   In the custodian: probe one listed node now.  (A helper, because
%   dict access inside receive/2's clauses is expanded before the receive.)
probe_listed(Id, State, Answer) :-
    (   member(Node, State.nodes), get_dict(id, Node, Id)
    ->  node_tier(Node, Tier),
        get_dict(probe_url, Node, Url),
        self(Me),
        spawn(probe_one(Id, Tier, Url, Me), _, [link(false)]),
        Answer = probing(Id)
    ;   Answer = not_listed
    ).

mark_exited(Id, State0, State, Answer) :-
    (   member(N, State0.nodes), N.id == Id
    ->  now(Now),
        maplist(stamp_exited(Id, Now), State0.nodes, Nodes),
        State = State0.put(nodes, Nodes),
        Answer = exited(Id)
    ;   State = State0, Answer = not_listed
    ).

stamp_exited(Id, Now, Node0, Node) :-
    (   get_dict(id, Node0, Id)
    ->  put_dict(exited_at, Node0, Now, Node)
    ;   Node = Node0
    ).

remove_registered(Id, State0, State, Answer) :-
    (   member(N, State0.nodes), N.id == Id, node_tier(N, registered)
    ->  exclude(has_id(Id), State0.nodes, Nodes),
        State = State0.put(nodes, Nodes),
        Answer = removed(Id)
    ;   State = State0, Answer = not_registered
    ).

%   At each sweep: a registered node not seen for evict_after seconds
%   (counted from its admission if it was never seen since) leaves.
evict_stale(State0, State) :-
    now(Now),
    reg_option(evict_after, After),
    exclude(stale_registered(Now, After), State0.nodes, Nodes),
    (   length(Nodes, L), length(State0.nodes, L)
    ->  State = State0
    ;   publish_replica(State0.put(nodes, Nodes), State)
    ).

stale_registered(Now, After, Node) :-
    node_tier(Node, registered),
    Since is max(Node.last_seen, Node.registered_at),
    Now - Since > After.


                /*******************************
                *     HTTP NOMINATION ROUTE     *
                *******************************/

%   POST /discovery/nominate with JSON {"url": "..."} or a form field
%   url=...; replies JSON {"answer": ..., ...}.  Rate-limited per client.

nominate_handler(Request) :-
    memberchk(method(options), Request),
    !,
    format("Status: 204~n~n").
nominate_handler(Request) :-
    (   memberchk(content_length(Len), Request), Len > 4096
    ->  Answer = refused(request_too_large)
    ;   \+ nomination_allowed(Request)
    ->  Answer = refused(rate_limited)
    ;   catch(nomination_url(Request, Url), _, fail)
    ->  nominate(Url, Answer)
    ;   Answer = refused(bad_request)
    ),
    answer_json(Answer, Json),
    reply_json_dict(Json).

nomination_url(Request, Url) :-
    http_read_data(Request, Data, [json_object(dict)]),
    (   is_dict(Data) -> get_dict(url, Data, Url)
    ;   is_list(Data) -> memberchk(url=Url, Data)
    ;   atom(Data) -> Url = Data
    ;   string(Data) -> Url = Data
    ).

answer_json(listed(Id), _{answer:listed, id:Id}) :- !.
answer_json(not_opted_in, _{answer:not_opted_in}) :- !.
answer_json(self_url_mismatch(R), _{answer:self_url_mismatch, reported:R}) :- !.
answer_json(unreachable(R), _{answer:unreachable, reason:R}) :- !.
answer_json(refused(R), _{answer:refused, reason:R}) :- !.
answer_json(Other, _{answer:refused, reason:Text}) :-
    term_to_atom(Other, Text).

%   At most nominations_per_window per client per window.  Behind the
%   edge proxy the client is the first X-Forwarded-For hop.
nomination_allowed(Request) :-
    client_key(Request, Key),
    now(Now),
    reg_option(nomination_window, Window),
    reg_option(nominations_per_window, Max),
    Cutoff is Now - Window,
    forall(( nomination_hit(K, T), T < Cutoff ), retractall(nomination_hit(K, T))),
    aggregate_all(count, nomination_hit(Key, _), Count),
    Count < Max,
    assertz(nomination_hit(Key, Now)).

client_key(Request, Key) :-
    (   memberchk(x_forwarded_for(XFF), Request),
        split_string(XFF, ",", " ", [First|_]),
        First \== ""
    ->  atom_string(Key, First)
    ;   memberchk(peer(Peer), Request)
    ->  term_to_atom(Peer, Key)
    ;   Key = unknown
    ).
