#!/usr/bin/env swipl

/** <file> start_local_web.pl — the home node of a local Prolog Web

Starts the home node of a local Prolog Web on this machine
(docs/LOCAL_WEB_PLAN.md, slice 1). The home node is a discovery hub that
lists the nodes of this machine only, and it serves Web Prolog Studio,
which runs on the browser node:

    swipl Deployment/start_local_web.pl

then open

    http://localhost:3060/studio           Web Prolog Studio
    http://localhost:3060/discovery-hub    the local web, as a network

It is Deployment/start_node.pl with these settings, each used only when
the environment or the config file (WP_CONFIG, else ./web-prolog.conf)
does not set it already:

    WP_PORT=3060
    WP_PUBLIC_URL=http://localhost:<port>
    WP_PROFILE=relation            the hub's narrow public contract, as n0's
    WP_AUTH=open, WP_ACK_PUBLIC=yes
    WP_IP_ALLOWLIST=127.0.0.0/8    only this machine may run goals
    WP_DISCOVERY_HUB=yes
    WP_DISCOVERY_ADMIT=loopback    list nodes on this machine only
    WP_DISCOVERY_SEED_FILE=Deployment/discovery-seed.local.pl  (no peers)
    WP_DESCRIPTION=Home node of a local Prolog Web …
    WP_DRAIN_GRACE_SECONDS=1

It also adds the /studio route (Deployment/local_web_studio.pl).

The node listens on every interface, as start_node.pl's nodes do: the
native node cannot yet be bound to loopback alone (plan §8 and §9). The
IP allowlist keeps other machines from running goals on it, but they can
still fetch its pages.
*/

:- dynamic local_web_dir/1.
:- prolog_load_context(directory, Dir), asserta(local_web_dir(Dir)).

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
    local_web_dir(Dir),
    local_web_default('WP_PORT', '3060'),
    (   getenv('WP_PORT', Port) -> true ; Port = 3060 ),
    format(atom(PublicUrl), 'http://localhost:~w', [Port]),
    local_web_default('WP_PUBLIC_URL', PublicUrl),
    local_web_default('WP_PROFILE', relation),
    local_web_default('WP_AUTH', open),
    local_web_default('WP_ACK_PUBLIC', yes),
    local_web_default('WP_IP_ALLOWLIST', '127.0.0.0/8'),
    local_web_default('WP_DISCOVERY_HUB', yes),
    local_web_default('WP_DISCOVERY_ADMIT', loopback),
    directory_file_path(Dir, 'discovery-seed.local.pl', Seed),
    local_web_default('WP_DISCOVERY_SEED_FILE', Seed),
    local_web_default('WP_DESCRIPTION',
                      'Home node of a local Prolog Web: the discovery hub for the nodes on this machine, and Web Prolog Studio.'),
    local_web_default('WP_DRAIN_GRACE_SECONDS', '1').

:- local_web_defaults.
:- use_module(local_web_studio).

%   start_node.pl's main runs once loading is done; it reads the settings
%   above and starts the node.
:- local_web_dir(Dir),
   directory_file_path(Dir, 'start_node.pl', StartNode),
   load_files(StartNode, []).
