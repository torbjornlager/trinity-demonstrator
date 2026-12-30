#!/usr/bin/env swipl

/** <file> start_node.pl — env-driven boot for a turn-key Web Prolog node

Reads configuration from environment variables, validates it, and
starts a node — or, with WP_CHECK=1, validates and exits without
binding a port (a deploy-time smoke test).

Secure by default:

  - WP_AUTH defaults to `private`.  Running a world-open node
    (WP_AUTH=open) additionally requires WP_ACK_PUBLIC=yes, so a public
    node is never started by accident.
  - WP_SANDBOX defaults to `blacklist` (deny a curated set of dangerous
    predicates, allow the rest) — the Web Prolog playground default, also
    the node's own default. Set WP_SANDBOX=whitelist for the stricter
    "reject anything not proven safe" policy on a hardened node.
  - Conservative limit defaults are baked in and overridable per knob.

Usage:

    ./Deployment/start_node.pl                  # reads env, starts, blocks
    WP_CHECK=1 ./Deployment/start_node.pl       # validate config, exit

The equivalent `swipl Deployment/start_node.pl` form remains available.
*/

:- initialization(main, main).

:- use_module(library(http/http_host), []).
:- use_module(library(http/thread_httpd), [http_stop_server/2]).
:- use_module(library(uri)).
:- use_module(library(settings)).
:- use_module(library(apply)).
:- use_module(admin_owners, [admin_owner_options/2]).
:- use_module(library(lists)).
:- use_module(library(yall)).

main :-
    catch(run, Error, report(Error)),
    !,
    halt(0).
main :-
    halt(2).                              % run failed without throwing

run :-
    load_web_prolog,
    set_setting(node_http_identity:anonymous_visitors, true),
    load_config_file,
    resolve_config(Config),
    resolve_discovery_admit(Admit),
    env_atom('WP_LOCAL_WEB_HUB', '', LocalWebHub),
    memberchk(public_url-PublicURL, Config),
    public_url_settings(PublicURL, _),
    env_atom('WP_TOKENS_FILE', '', TokensFile),
    resolve_default_caps(DefaultCaps),
    resolve_ip_list('WP_IP_BLOCKLIST', IpBlock),
    resolve_ip_list('WP_IP_ALLOWLIST', IpAllow),
    anon_per_ip_flag(AnonPerIp),
    env_int('WP_AUTO_BAN_THRESHOLD', 0, AutoBanThreshold),
    env_int('WP_AUTO_BAN_WINDOW_SECONDS', 60, AutoBanWindow),
    env_int('WP_AUTO_BAN_SECONDS', 900, AutoBanSeconds),
    (   getenv('WP_CHECK', '1')
    ->  print_config(Config),
        print_discovery_admit(Admit),
        print_local_web_hub(LocalWebHub),
        print_tokens_config(TokensFile),
        print_default_caps(DefaultCaps),
        print_ip_lists(IpBlock, IpAllow),
        print_anon_per_ip(AnonPerIp),
        print_auto_ban(AutoBanThreshold, AutoBanWindow, AutoBanSeconds),
        format("~nConfiguration OK (WP_CHECK set; not binding a port).~n", [])
    ;   apply_public_url(Config),
        memberchk(port-Port, Config),
        memberchk(options-Options, Config),
        print_config(Config),
        print_discovery_admit(Admit),
        print_local_web_hub(LocalWebHub),
        print_tokens_config(TokensFile),
        print_default_caps(DefaultCaps),
        print_ip_lists(IpBlock, IpAllow),
        print_anon_per_ip(AnonPerIp),
        print_auto_ban(AutoBanThreshold, AutoBanWindow, AutoBanSeconds),
        maybe_load_local_web_studio(LocalWebHub),
        setup_token_store(TokensFile),
        apply_default_caps(DefaultCaps),
        node_ip_policy:set_ip_blocklist(IpBlock),
        node_ip_policy:set_ip_allowlist(IpAllow),
        set_setting(node_auth:anon_per_ip, AnonPerIp),
        set_setting(node_ip_policy:auto_ban_threshold, AutoBanThreshold),
        set_setting(node_ip_policy:auto_ban_window_seconds, AutoBanWindow),
        set_setting(node_ip_policy:auto_ban_seconds, AutoBanSeconds),
        script_dir(BootDir), directory_file_path(BootDir, 'browser_activity.pl', ActivityFile),
        use_module(ActivityFile, []),
        node(Port, Options),
        maybe_attach_discovery_hub(Port, Admit),
        install_drain_on_signal(Port),
        format("~nNode up on port ~w.~n", [Port]),
        flush_output,
        run_node_started_hooks(Port),
        thread_get_message(drain),        % woken by the signal handler;
                                          % otherwise blocks forever (the
                                          % process is the unit of liveness)
        graceful_shutdown(Port)
    ).

%!  install_drain_on_signal(+Port) is det.
%
%   On SIGTERM/SIGINT (docker stop, systemctl stop, Ctrl-C), flip the
%   node into maintenance so /readyz drops to 503 and new work is
%   refused, then wake the main thread to drain and exit.  Standard
%   zero-downtime shutdown: the load balancer stops routing on the
%   readiness flip while in-flight work finishes during the grace
%   period.
:- dynamic drain_port/1.

install_drain_on_signal(Port) :-
    retractall(drain_port(_)),
    assertz(drain_port(Port)),
    on_signal(term, _, drain_signal),
    on_signal(int, _, drain_signal).

%  on_signal/3 calls the handler with the signal as its one argument,
%  so it must be an atom predicate name (not a curried compound); the
%  port comes from drain_port/1.
drain_signal(_Signal) :-
    ( drain_port(Port) -> catch(node_runtime_state:set_node_maintenance(Port, true), _, true) ; true ),
    catch(thread_send_message(main, drain), _, true).

%!  maybe_attach_discovery_hub(+Port, +Admit) is det.
%
%   In discovery-hub mode, load the owner-local hub bootstrap and attach
%   the registry custodian to the node we just started (whose shared
%   database is already discovery_directory.pl).  A seed file
%   (WP_DISCOVERY_SEED_FILE — plain `seed_node/2.` facts) overrides the
%   built-in public seed; one without seed_node/2 facts lists the hub
%   alone.  Admit (WP_DISCOVERY_ADMIT) is `public`, the default, or
%   `loopback` for a local hub that lists nodes on this machine only
%   (docs/LOCAL_WEB_PLAN.md §3.3).  No-op when the mode is off.
maybe_attach_discovery_hub(Port, Admit) :-
    ( discovery_hub_enabled
    ->  discovery_hub_path(HubFile),
        use_module(HubFile),
        (   Admit == loopback
        ->  discovery_hub:set_registration_options([allow_unsafe_addresses(loopback)])
        ;   true
        ),
        ( env_atom('WP_DISCOVERY_SEED_FILE', '', SeedFile), SeedFile \== ''
        ->  discovery_hub:load_seed_file(SeedFile),
            format("  discovery seed: ~w~n", [SeedFile])
        ;   format("  discovery seed: built-in default~n", [])
        ),
        discovery_hub:attach_discovery_hub(Port),
        ( getenv('WP_DISCOVERY_SITES_FILE', Sites), Sites \== '', Admit == 'public'
        -> example_service_file('discovery_admin.pl', AdminFile),
           use_module(AdminFile, []), discovery_admin:attach(Port, Sites)
        ; true ),
        format("Discovery hub registry attached on port ~w.~n", [Port])
    ;   true
    ).

%!  node_started_hook(+Port) is semidet.
%
%   Multifile: what a deployment adds runs once the node listens, for
%   example the local web's launcher (examples/services/local_web_launcher.pl),
%   which prints its links then. A hook that fails or throws is reported
%   and does not stop the node.
:- multifile node_started_hook/1.
:- dynamic node_started_hook/1.

run_node_started_hooks(Port) :-
    forall(catch(node_started_hook(Port), E, ( print_message(error, E), fail )),
           true).

%!  maybe_load_local_web_studio(+Hub) is det.
%
%   WP_LOCAL_WEB_HUB names the home node of the local Prolog Web this
%   node belongs to (docs/LOCAL_WEB_PLAN.md). The node then serves
%   Web Prolog Studio at /studio (Deployment/local_web_studio.pl), whose
%   node menu lists the local hub's nodes.
maybe_load_local_web_studio('') :- !.
maybe_load_local_web_studio(_) :-
    script_dir(Dir),
    directory_file_path(Dir, 'local_web_studio.pl', File),
    use_module(File).

print_local_web_hub('') :- !.
print_local_web_hub(Hub) :-
    format("  local_web_hub: ~w (serves /studio)~n", [Hub]).

%!  resolve_discovery_admit(-Admit) is det.
%
%   WP_DISCOVERY_ADMIT: which addresses a discovery hub admits.  `public`
%   (the default): https addresses of public machines; `loopback`: the
%   addresses of this machine only, http allowed, for a local hub.
resolve_discovery_admit(Admit) :-
    one_of('WP_DISCOVERY_ADMIT', [public, loopback], public, Admit).

print_discovery_admit(Admit) :-
    (   discovery_hub_enabled
    ->  format("  discovery_admit: ~w~n", [Admit])
    ;   true
    ).

%!  setup_token_store(+File) is det.
%
%   Turn on bearer-token persistence at File and load any existing
%   tokens, so issued tokens survive restarts.  Empty ⇒ in-memory only.
setup_token_store('') :- !.
setup_token_store(File) :-
    node_tokens:set_tokens_file(File),
    node_tokens:load_tokens.

%!  resolve_default_caps(-Caps) is det.
%
%   The "registered" capability tier from WP_AUTHENTICATED_DEFAULT_CAPS
%   (comma-separated). Validated; admin and internal_transport are
%   refused as a blanket default — grant those per-principal only.
resolve_default_caps(Caps) :-
    csv_atoms('WP_AUTHENTICATED_DEFAULT_CAPS', Caps0),
    (   Caps0 == []
    ->  Caps = []
    ;   node_capabilities:normalize_capabilities(Caps0, Caps),
        forall(member(C, Caps), safe_default_cap(C))
    ).

safe_default_cap(C) :-
    (   memberchk(C, [admin, internal_transport])
    ->  throw(error(domain_error(safe_default_capability, C),
                    context(resolve_default_caps/1,
                            'admin / internal_transport cannot be a blanket authenticated tier; grant them per-principal')))
    ;   true
    ).

apply_default_caps([]) :- !.
apply_default_caps(Caps) :-
    set_setting(node_auth:authenticated_default_capabilities, Caps).

print_default_caps([]) :-
    !,
    format("  authenticated_default_caps: (none; unconfigured authenticated principals are denied)~n", []).
print_default_caps(Caps) :-
    format("  authenticated_default_caps: ~w  (the \"registered\" tier)~n", [Caps]).

%!  resolve_ip_list(+EnvName, -Patterns) is det.
%
%   IPv4 CIDRs / exact IPs from a comma-separated var; each validated so
%   a typo fails loudly rather than silently matching nothing.
resolve_ip_list(EnvName, Patterns) :-
    csv_atoms(EnvName, Patterns),
    forall(member(P, Patterns), valid_ip_pattern_or_throw(EnvName, P)).

valid_ip_pattern_or_throw(EnvName, Pattern) :-
    (   node_ip_policy:valid_ip_pattern(Pattern)
    ->  true
    ;   throw(error(domain_error(ip_pattern, Pattern),
                    context(resolve_ip_list/2,
                            EnvName)))
    ).

print_ip_lists([], []) :-
    !,
    format("  ip access control: (none)~n", []).
print_ip_lists(Block, Allow) :-
    ( Block == [] -> true ; format("  ip_blocklist: ~w~n", [Block]) ),
    ( Allow == [] -> true ; format("  ip_allowlist: ~w  (only these may execute)~n", [Allow]) ).

%!  anon_per_ip_flag(-Bool) is det.
%
%   WP_ANON_PER_IP (env / config): individualise the anonymous principal
%   per client IP, so it isn't one shared rate/limit/audit bucket.
anon_per_ip_flag(Bool) :-
    env_atom('WP_ANON_PER_IP', no, Value),
    ( memberchk(Value, [yes, true, on, '1']) -> Bool = true ; Bool = false ).

print_anon_per_ip(true) :-
    !,
    format("  anon_per_ip: on (anonymous is individualised per client IP)~n", []).
print_anon_per_ip(false) :-
    format("  anon_per_ip: off (shared anonymous principal)~n", []).

print_auto_ban(Threshold, _, _) :-
    Threshold =< 0,
    !,
    format("  auto_ban: off~n", []).
print_auto_ban(Threshold, Window, Seconds) :-
    format("  auto_ban: ~w rate-limit offenses / ~w s -> ban ~w s~n",
           [Threshold, Window, Seconds]).

print_tokens_config('') :-
    !,
    format("  tokens_file: (none; bearer tokens are in-memory only)~n", []).
print_tokens_config(File) :-
    format("  tokens_file: ~w~n", [File]).

graceful_shutdown(Port) :-
    env_int('WP_DRAIN_GRACE_SECONDS', 10, Grace),
    format("Draining (grace ~w s); /readyz now 503, refusing new work.~n", [Grace]),
    flush_output,
    catch(node_runtime_state:set_node_maintenance(Port, true), _, true),
    catch(sleep(Grace), _, true),
    catch(http_stop_server(Port, []), _, true),
    format("Drained; stopping.~n", []),
    flush_output.

report(Error) :-
    (   message_text(Error, Text)
    ->  format(user_error, "web-prolog node failed to start:~n  ~w~n", [Text])
    ;   format(user_error, "web-prolog node failed to start:~n  ~q~n", [Error])
    ),
    halt(2).

message_text(Error, Text) :-
    prolog:message(Error, Parts, []),
    parts_text(Parts, Text).

parts_text(Parts, Text) :-
    with_output_to(string(Text),
        forall(member(P, Parts), emit_part(P))).

emit_part(nl) :- !, nl.
emit_part(Fmt-Args) :- !, format(Fmt, Args).
emit_part(Atom) :- format("~w", [Atom]).

%!  load_web_prolog is det.
%
% Same pinned dependency as load.pl, including in Docker and CI.
:- dynamic script_dir/1.
:- prolog_load_context(directory,D),asserta(script_dir(D)).
load_web_prolog :-
    script_dir(Dir),directory_file_path(Dir,'../demonstrator_startup.pl',Loader),
    use_module(Loader,[]),demonstrator_startup:load_native(user).


                /*******************************
                *        CONFIG RESOLUTION     *
                *******************************/

resolve_config([port-Port, public_url-PublicURL, options-Options]) :-
    env_int('WP_PORT', 3060, Port),
    env_atom('WP_PUBLIC_URL', '', PublicURL),
    one_of('WP_PROFILE', [relation, isobase, isotope, actor], actor, Profile),
    one_of('WP_AUTH', [open, dev, private], private, Auth),
    one_of('WP_LANGUAGES', [portable, swi, both], portable, Languages),
    one_of('WP_SANDBOX', [whitelist, blacklist], blacklist, Sandbox),
    ack_public(Auth),
    % Keep these defaults aligned with the managed node's Admin settings.
    seconds_option('WP_TIMEOUT', 10, nonnegative, Timeout),
    seconds_option('WP_TIME_LIMIT', 300, session, TimeLimit),
    seconds_option('WP_IDLE_LIMIT', 300, session, IdleLimit),
    positive_int('WP_CACHE_SIZE', 100, CacheSize),
    seconds_option('WP_CACHE_TTL', 300, positive, CacheTTL),
    positive_int('WP_MAX_INFLIGHT', 3, MaxInflight),
    positive_int('WP_MAX_SESSIONS_PER_PRINCIPAL', 8, MaxSessions),
    positive_int('WP_MAX_WS_ACTORS_PER_PRINCIPAL', 16, MaxWSActors),
    rate_window_option(RateWindow),
    positive_int('WP_MAX_CALLS_PER_WINDOW', 120, MaxCalls),
    positive_int('WP_MAX_SPAWNS_PER_WINDOW', 120, MaxSpawns),
    positive_int('WP_MAX_WS_COMMANDS_PER_WINDOW', 1000, MaxWSCommands),
    positive_int('WP_MAX_TERM_BYTES', 32768, MaxTermBytes),
    positive_int('WP_MAX_LOAD_TEXT_BYTES', 131072, MaxLoadTextBytes),
    positive_int('WP_MAX_WS_FRAME_BYTES', 262144, MaxWSFrameBytes),
    positive_int('WP_MAX_ADMIN_JSON_BYTES', 65536, MaxAdminJSONBytes),
    %  Resource ceilings — bounded by default (a turn-key public node
    %  must survive one client's runaway goal). Set to 0 to disable.
    env_int('WP_MAX_ACTOR_STACK_BYTES', 268435456, MaxActorStackBytes),
    env_int('WP_MAX_CALL_INFERENCES', 1000000000, MaxCallInferences),
    env_int('WP_MAX_ACTORS', 10000, MaxActors),
    %  Interaction-log rotation — bound the durable JSONL on disk.
    env_int('WP_MAX_LOG_BYTES', 52428800, MaxLogBytes),
    env_int('WP_MAX_LOG_BACKUPS', 5, MaxLogBackups),
    csv_atoms('WP_WS_ALLOWED_ORIGINS', WsOrigins),
    csv_atoms('WP_LOAD_URI_ORIGINS', LoadUriOrigins),
    csv_atoms('WP_TUTORIAL_SECTIONS', TutorialSections0),
    ws_origins_option(WsOrigins, WsOpts),
    load_uri_option(LoadUriOrigins, LoadUriOpts),
    tutorial_sections_option(TutorialSections0, TutorialOpts),
    env_atom('WP_DESCRIPTION', '', Description),
    description_option(Description, DescriptionOpts),
    csv_atoms('WP_DISCOVERY_HUBS', DiscoveryHubs),
    discovery_hubs_option(DiscoveryHubs, DiscoveryOpts),
    env_atom('WP_LOCATION', '', LocationText),
    location_option(LocationText, LocationOpts),
    owner_option(Auth, OwnerOpts),
    admin_owner_options(AdminOwnerOpts),
    shared_db_option(SharedOpts),
    append([
        [ languages(Languages),
          sandbox(Sandbox),
          profile(Profile),
          auth(Auth),
          timeout(Timeout),
          time_limit(TimeLimit),
          idle_limit(IdleLimit),
          cache_size(CacheSize),
          cache_ttl(CacheTTL),
          max_inflight_calls(MaxInflight),
          max_sessions_per_principal(MaxSessions),
          max_ws_actors_per_principal(MaxWSActors),
          rate_window_seconds(RateWindow),
          max_call_requests_per_window(MaxCalls),
          max_session_spawns_per_window(MaxSpawns),
          max_ws_commands_per_window(MaxWSCommands),
          max_ws_frame_bytes(MaxWSFrameBytes),
          max_admin_json_bytes(MaxAdminJSONBytes),
          max_term_text_bytes(MaxTermBytes),
          max_load_text_bytes(MaxLoadTextBytes),
          max_actor_stack_bytes(MaxActorStackBytes),
          max_call_inferences(MaxCallInferences),
          max_actors(MaxActors),
          max_interaction_log_bytes(MaxLogBytes),
          max_interaction_log_backups(MaxLogBackups)
        ],
        WsOpts,
        LoadUriOpts,
        TutorialOpts,
        DescriptionOpts,
        DiscoveryOpts,
        LocationOpts,
        OwnerOpts,
        AdminOwnerOpts,
        SharedOpts
    ], Options).

%!  ack_public(+Auth) is det.
%
%   The secure-by-default gate: a world-open node must be opted into
%   explicitly, so WP_AUTH=open without WP_ACK_PUBLIC=yes is refused.
ack_public(open) :-
    !,
    (   env_atom('WP_ACK_PUBLIC', no, Ack), Ack == yes
    ->  true
    ;   throw(refuse_open_without_ack)
    ).
ack_public(_).

ws_origins_option([], []) :- !.
ws_origins_option(Origins, [ws_allowed_origins(Origins)]).

load_uri_option([], []) :- !.
load_uri_option(Origins, [load_uri_allowed_origins(Origins)]).

tutorial_sections_option([], [tutorial_sections([all])]) :- !.
tutorial_sections_option(Sections, [tutorial_sections(Sections)]).

%  WP_DESCRIPTION: the node's one-line self-description in /node_info.
description_option('', []) :- !.
description_option(Description, [description(Description)]).

%  WP_DISCOVERY_HUBS: comma-separated discovery hubs this node asks to be
%  listed by (its /node_info `discovery_hubs`; discovery hub plan §5.1),
%  e.g. https://n0.elfenbenstornet.se.  Unset: not opted in.
discovery_hubs_option([], []) :- !.
discovery_hubs_option(Hubs, [discovery_hubs(Hubs)]).

%  WP_LOCATION: "lat,lng,place", e.g. "57.70,11.97,Gothenburg, Sweden"
%  (the place may itself contain commas).  Advertised as `location`.
location_option('', []) :- !.
location_option(Text, [location(Lat, Lng, Place)]) :-
    atom_string(Text, S),
    split_string(S, ",", "", [LatS0, LngS0|PlaceParts]),
    split_string(LatS0, "", " \t", [LatS]),
    split_string(LngS0, "", " \t", [LngS]),
    number_string(Lat, LatS),
    number_string(Lng, LngS),
    atomic_list_concat(PlaceParts, ',', Place0),
    split_string(Place0, "", " \t", [Place]),
    !.
location_option(Text, _) :-
    throw(error(domain_error(wp_location, Text),
                context(location_option/2, 'WP_LOCATION is "lat,lng,place"'))).

% Explicit startup owners apply independently of the public execution profile.
admin_owner_options(Options) :-
    csv_atoms('WP_ADMIN_OWNERS', Owners),
    admin_owner_options(Owners, Options).

owner_option(private, [owner(Owner)]) :-
    env_atom('WP_OWNER', '', Owner),
    Owner \== '',
    !.
owner_option(_, []).

%  An explicit WP_SHARED_DB_FILE always wins and replaces the default.
%  Otherwise, in discovery-hub mode the node's shared database IS the hub's
%  read side (discovery_directory.pl), so the replica the registry publishes
%  is reachable over /call.  WP_SHARED_DB_OVERLAY_FILE keeps the normal node
%  database and appends deployment-specific clauses to it.
shared_db_option([load_shared_db_file(File)]) :-
    env_atom('WP_SHARED_DB_FILE', '', File),
    File \== '',
    !.
shared_db_option([load_shared_db_file(File)]) :-
    discovery_hub_enabled,
    !,
    discovery_directory_path(File).
shared_db_option([load_shared_db_file(DefaultFile),
                  load_shared_db_file(OverlayFile)]) :-
    env_atom('WP_SHARED_DB_OVERLAY_FILE', '', OverlayFile),
    OverlayFile \== '',
    !,
    node_startup_options:default_node_shared_db_file(DefaultFile).
shared_db_option([]).


%!  discovery_hub_enabled is semidet.
%
%   True when WP_DISCOVERY_HUB opts this node into being a discovery hub
%   (n0): it serves discovery_directory.pl and runs the registry
%   custodian that probes the seed nodes and publishes the live register.
discovery_hub_enabled :-
    env_atom('WP_DISCOVERY_HUB', no, V),
    memberchk(V, [yes, true, on, '1']).

%!  discovery_directory_path(-File) is det.
%!  discovery_hub_path(-File) is det.
%
%   The example sources, resolved relative to this script
%   (Deployment/../examples/services/...), so they work from a checkout
%   and from the container image alike.
discovery_directory_path(File) :-
    example_service_file('discovery_directory.pl', File).

discovery_hub_path(File) :-
    example_service_file('discovery_hub.pl', File).

example_service_file(Name, File) :-
    script_dir(Dir),
    atomic_list_concat([Dir, '/../examples/services/', Name], Path),
    absolute_file_name(Path, File, [access(read)]).


                /*******************************
                *         PUBLIC URL           *
                *******************************/

%!  apply_public_url(+Config) is det.
%
%   When WP_PUBLIC_URL is set (the node sits behind a TLS-terminating
%   reverse proxy), advertise that URL via SWI's http:public_* settings
%   so self_node_url/1, cross-node addressing, and node-relative
%   src_uri resolve to the public name rather than localhost:Port.
apply_public_url(Config) :-
    memberchk(public_url-URL, Config),
    public_url_settings(URL, Settings),
    forall(member(Name-Value, Settings), set_setting(http:Name, Value)).

% Parse without changing global settings: WP_CHECK and startup share this
% validation. Only an HTTP(S) origin is a meaningful advertised node URL.
public_url_settings('', []) :- !.
public_url_settings(URL, Settings) :-
    (   catch(valid_public_url(URL, Scheme, Host, Port), _, fail)
    ->  Settings = [public_scheme-Scheme, public_host-Host, public_port-Port]
    ;   throw(error(domain_error(public_url, URL),
                    context(public_url_settings/2,
                            'WP_PUBLIC_URL must be an absolute HTTP(S) origin with a host and valid port')))
    ).

valid_public_url(URL, Scheme, Host, Port) :-
    uri_components(URL, Components),
    uri_data(scheme, Components, Scheme0),
    atom(Scheme0), downcase_atom(Scheme0, Scheme),
    memberchk(Scheme, [http, https]),
    uri_data(authority, Components, Authority),
    atom(Authority), Authority \== '',
    uri_authority_components(Authority, AC),
    uri_authority_data(host, AC, Host),
    atom(Host), Host \== '',
    \+ (sub_atom(Host, _, 1, _, C), char_type(C, space)),
    uri_authority_data(user, AC, User), var(User),
    uri_authority_data(password, AC, Password), var(Password),
    uri_authority_data(port, AC, Port0),
    ( var(Port0) -> default_scheme_port(Scheme, Port) ; Port = Port0 ),
    integer(Port), between(1, 65535, Port),
    uri_data(path, Components, Path), memberchk(Path, ['', '/']),
    uri_data(search, Components, Search), var(Search),
    uri_data(fragment, Components, Fragment), var(Fragment).

default_scheme_port(https, 443).
default_scheme_port(http, 80).


                /*******************************
                *         CONFIG FILE          *
                *******************************/

%  A declarative config file is the canonical surface; environment
%  variables override it per-knob (env > file > built-in default).
%  The file holds `key = Value.` Prolog terms, where `key` is the WP_*
%  variable name without the prefix, lowercased — e.g.
%
%      profile = actor.
%      auth = private.
%      public_url = 'https://node.example.com'.
%      max_actors = 10000.
%      ws_allowed_origins = ['https://node.example.com'].
%
%  Path: WP_CONFIG if set (and the file must then exist), else
%  ./web-prolog.conf if present, else no file.

:- dynamic config_value/2.

load_config_file :-
    retractall(config_value(_, _)),
    (   config_file_path(Path)
    ->  (   exists_file(Path)
        ->  read_config_terms(Path),
            assertz(config_value('$config_file', Path))
        ;   throw(config_file_missing(Path))
        )
    ;   true
    ).

config_file_path(Path) :-
    getenv('WP_CONFIG', Path0),
    Path0 \== '',
    !,
    Path = Path0.
config_file_path('web-prolog.conf') :-
    exists_file('web-prolog.conf').

read_config_terms(Path) :-
    setup_call_cleanup(
        open(Path, read, Stream),
        read_config_stream(Path, Stream),
        close(Stream)).

read_config_stream(Path, Stream) :-
    catch(read_term(Stream, Term, []),
          SyntaxError,
          throw(bad_config_syntax(Path, SyntaxError))),
    (   Term == end_of_file
    ->  true
    ;   (   Term = (Key = Value), atom(Key)
        ->  retractall(config_value(Key, _)),
            assertz(config_value(Key, Value))
        ;   throw(bad_config_term(Term))
        ),
        read_config_stream(Path, Stream)
    ).

config_lookup(EnvName, Value) :-
    env_to_config_key(EnvName, Key),
    config_value(Key, Value).

env_to_config_key(EnvName, Key) :-
    atom_concat('WP_', Rest, EnvName),
    downcase_atom(Rest, Key).


                /*******************************
                *         ENV HELPERS          *
                *******************************/

env_atom(Name, Default, Value) :-
    (   getenv(Name, A), A \== ''
    ->  Value = A
    ;   config_lookup(Name, V)
    ->  to_config_atom(V, Value)
    ;   Value = Default
    ).

to_config_atom(V, V) :- atom(V), !.
to_config_atom(V, A) :- atom_number(A, V), !.    % integer/float ⇒ atom
to_config_atom(V, A) :- term_to_atom(V, A).

env_int(Name, Default, Value) :-
    (   getenv(Name, A), A \== ''
    ->  (   atom_number(A, N), integer(N)
        ->  Value = N
        ;   throw(bad_integer_env(Name, A))
        )
    ;   config_lookup(Name, V)
    ->  (   integer(V)
        ->  Value = V
        ;   throw(bad_integer_config(Name, V))
        )
    ;   Value = Default
    ).

positive_int(Name, Default, Value) :-
    env_int(Name, Default, Value),
    ( Value > 0 -> true ; throw(bad_resource_setting(Name, positive_integer)) ).

% Environment wins over file, including the legacy WP_RATE_WINDOW alias.
rate_window_option(Value) :-
    (   getenv('WP_RATE_WINDOW_SECONDS', A), A \== ''
    ->  Name = 'WP_RATE_WINDOW_SECONDS'
    ;   getenv('WP_RATE_WINDOW', B), B \== ''
    ->  Name = 'WP_RATE_WINDOW'
    ;   config_lookup('WP_RATE_WINDOW_SECONDS', _)
    ->  Name = 'WP_RATE_WINDOW_SECONDS'
    ;   Name = 'WP_RATE_WINDOW'
    ),
    positive_int(Name, 60, Value).

seconds_option(Name, Default, Kind, Value) :-
    env_atom(Name, Default, Raw),
    (   Kind == session, Raw == infinite
    ->  Value = infinite
    ;   ( number(Raw) -> N = Raw ; atom_number(Raw, N) ),
        ( float(N) -> float_class(N, Class), memberchk(Class,[normal,subnormal,zero]) ; true ),
        ( Kind == nonnegative -> N >= 0 ; N > 0 )
    ->  Value = N
    ;   throw(bad_resource_setting(Name, Kind))
    ).

one_of(Name, Allowed, Default, Value) :-
    env_atom(Name, Default, V),
    (   memberchk(V, Allowed)
    ->  Value = V
    ;   throw(bad_enum_env(Name, V, Allowed))
    ).

csv_atoms(Name, Atoms) :-
    (   getenv(Name, A), A \== ''
    ->  parse_csv_atoms(A, Atoms)
    ;   config_lookup(Name, V)
    ->  (   is_list(V) -> Atoms = V ; parse_csv_atoms(V, Atoms) )
    ;   Atoms = []
    ).

parse_csv_atoms(A, Atoms) :-
    atom_string(A, S),
    split_string(S, ",", " \t", Parts0),
    exclude(==(""), Parts0, Parts),
    maplist([P,At]>>atom_string(At,P), Parts, Atoms).


                /*******************************
                *           OUTPUT             *
                *******************************/

print_config([port-Port, public_url-URL, options-Options]) :-
    format("web-prolog node configuration~n", []),
    ( config_value('$config_file', Path)
    -> format("  config file: ~w (env vars override)~n", [Path])
    ;  format("  config file: none (env vars + defaults)~n", []) ),
    format("  port:        ~w~n", [Port]),
    ( URL == '' -> true ; format("  public_url:  ~w~n", [URL]) ),
    forall(member(Opt, Options), print_option(Opt)).

print_option(Opt) :-
    Opt =.. [Name|Args],
    format("  ~w: ~w~n", [Name, Args]).

:- multifile prolog:message//1.

prolog:message(refuse_open_without_ack) -->
    [ 'WP_AUTH=open starts a world-open node that executes untrusted'-[], nl,
      'code from anyone on the network. To confirm this is intended,'-[], nl,
      'also set WP_ACK_PUBLIC=yes. Refusing to start.'-[] ].
prolog:message(bad_enum_env(Name, V, Allowed)) -->
    [ '~w=~w is not valid; expected one of ~w.'-[Name, V, Allowed] ].
prolog:message(bad_integer_env(Name, V)) -->
    [ '~w=~w is not an integer.'-[Name, V] ].
prolog:message(config_file_missing(Path)) -->
    [ 'WP_CONFIG points at ~w, which does not exist.'-[Path] ].
prolog:message(bad_config_term(Term)) -->
    [ 'config file has a bad entry: ~q (expected `key = Value.`).'-[Term] ].
prolog:message(bad_config_syntax(Path, _Error)) -->
    [ 'config file ~w has a syntax error (expected `key = Value.` terms).'-[Path] ].
prolog:message(bad_integer_config(Name, V)) -->
    [ 'config key for ~w is ~q, which is not an integer.'-[Name, V] ].

prolog:message(bad_resource_setting(Name, positive_integer)) -->
    [ '~w must be a positive integer.'-[Name] ].
prolog:message(bad_resource_setting(Name, positive)) -->
    [ '~w must be a positive number of seconds.'-[Name] ].
prolog:message(bad_resource_setting(Name, nonnegative)) -->
    [ '~w must be a nonnegative number of seconds.'-[Name] ].
prolog:message(bad_resource_setting(Name, session)) -->
    [ '~w must be positive seconds or infinite.'-[Name] ].
