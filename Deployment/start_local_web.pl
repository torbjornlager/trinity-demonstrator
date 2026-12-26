#!/usr/bin/env swipl

/** <file> start_local_web.pl — the home node of a local Prolog Web

Starts the home node of a local Prolog Web on this machine
(docs/LOCAL_WEB_PLAN.md, slices 1 to 5). The home node is a discovery
hub that lists the nodes of this machine only, it serves Web Prolog
Studio, which runs on the browser node, and it starts and stops other
nodes on this machine:

    swipl Deployment/start_local_web.pl

Once up, it opens the admin link in the browser: the hub page with the
admin token, which only that link carries, where the local web is a
network and nodes are started and stopped. The console prints the link
too, with these:

    http://localhost:3060/studio           Web Prolog Studio
    http://localhost:3060/discovery-hub    the local web, as a network

WP_LOCAL_WEB_OPEN=no keeps the browser closed; by default it opens only
when the console is a terminal. On the first start, the description of
the local web describes two nodes, alpha and beta, and the home node
starts them.

It is Deployment/start_node.pl with these settings, each used only when
the environment or the config file (WP_CONFIG, else ./web-prolog.conf)
does not set it already:

    WP_PORT=3060
    WP_PUBLIC_URL=http://localhost:<port>
    WP_PROFILE=relation            the hub's narrow public contract, as n0's
    WP_LANGUAGES=both                  inherited by the local nodes
    WP_AUTH=open, WP_ACK_PUBLIC=yes
    WP_IP_ALLOWLIST=127.0.0.0/8    only this machine may run goals
    WP_DISCOVERY_HUB=yes
    WP_DISCOVERY_ADMIT=loopback    list nodes on this machine only
    WP_DISCOVERY_SEED_FILE=Deployment/discovery-seed.local.pl  (no peers)
    WP_DESCRIPTION=Home node of a local Prolog Web …
    WP_DRAIN_GRACE_SECONDS=1
    WP_MAX_CALLS_PER_WINDOW=6000   all of this machine is one client
    WP_MAX_INFLIGHT=16
    WP_LOCAL_WEB_HUB=<the public URL>   so start_node.pl adds /studio
                                        (Deployment/local_web_studio.pl)

It also loads the launcher (examples/services/local_web_launcher.pl),
whose own settings are WP_LOCAL_WEB_DIR, the folder for the description
of the local web (local_web.pl), the nodes' logs and the admin token
(~/.local-prolog-web), and WP_LOCAL_WEB_PORTS, the ports for the nodes it
starts (3061-3099). Once up, the home node starts the nodes local_web.pl
describes, so the local web comes back after a restart.

The node listens on every interface, as start_node.pl's nodes do: the
native node cannot yet be bound to loopback alone (plan §8 and §9). The
IP allowlist keeps other machines from running goals on it, but they can
still fetch its pages. The launcher's admin routes accept only requests
that name the home node as localhost or a loopback address, come from
its own pages and carry the admin token.
*/

:- dynamic local_web_script_dir/1.
:- prolog_load_context(directory, Dir), asserta(local_web_script_dir(Dir)).

%   Set Name to Value unless the environment or the config file sets it.
local_web_default(Name, Value) :-
    (   getenv(Name, Old), Old \== ''
    ->  true
    ;   configured(Name)
    ->  true
    ;   setenv(Name, Value)
    ).

%   start_node.pl reads `key = Value.` terms from WP_CONFIG, else from
%   ./web-prolog.conf, with keys such as `port` for WP_PORT; a setting
%   made there is left to it.
configured(Name) :-
    config_file(File),
    atom_concat('WP_', Rest, Name),
    downcase_atom(Rest, Key),
    catch(setup_call_cleanup(open(File, read, In),
                             configured_in(In, Key),
                             close(In)),
          _, fail).

config_file(File) :-
    (   getenv('WP_CONFIG', File0), File0 \== ''
    ->  File = File0
    ;   File = 'web-prolog.conf'
    ),
    exists_file(File).

configured_in(In, Key) :-
    repeat,
    read_term(In, Term, []),
    (   Term == end_of_file
    ->  !, fail
    ;   Term = (Key = _)
    ->  !
    ;   fail
    ).

local_web_defaults :-
    local_web_script_dir(Dir),
    local_web_default('WP_PORT', '3060'),
    (   getenv('WP_PORT', Port) -> true ; Port = 3060 ),
    format(atom(PublicUrl), 'http://localhost:~w', [Port]),
    local_web_default('WP_PUBLIC_URL', PublicUrl),
    local_web_default('WP_PROFILE', relation),
    local_web_default('WP_LANGUAGES', both),
    local_web_default('WP_AUTH', open),
    local_web_default('WP_ACK_PUBLIC', yes),
    local_web_default('WP_IP_ALLOWLIST', '127.0.0.0/8'),
    local_web_default('WP_DISCOVERY_HUB', yes),
    local_web_default('WP_DISCOVERY_ADMIT', loopback),
    directory_file_path(Dir, 'discovery-seed.local.pl', Seed),
    local_web_default('WP_DISCOVERY_SEED_FILE', Seed),
    local_web_default('WP_DESCRIPTION',
                      'Home node of a local Prolog Web: the discovery hub for the nodes on this machine, and Web Prolog Studio.'),
    local_web_default('WP_DRAIN_GRACE_SECONDS', '1'),
    % Every page and node on this machine asks the hub as one anonymous
    % client at 127.0.0.1: the hub page, each Studio's node menu, and the
    % launcher. A public node's limits (120 calls a minute, 3 at a time)
    % would leave the pages with a stale register.
    local_web_default('WP_MAX_CALLS_PER_WINDOW', '6000'),
    local_web_default('WP_MAX_INFLIGHT', '16'),
    getenv('WP_PUBLIC_URL', Hub),
    local_web_default('WP_LOCAL_WEB_HUB', Hub).

:- local_web_defaults.
%   The launcher, from the examples beside the discovery hub.
:- local_web_script_dir(Dir),
   directory_file_path(Dir, '../examples/services/local_web_launcher.pl', Launcher),
   use_module(Launcher, []).

%   start_node.pl's main runs once loading is done; it reads the settings
%   above and starts the node.
:- local_web_script_dir(Dir),
   directory_file_path(Dir, 'start_node.pl', StartNode),
   load_files(StartNode, []).
