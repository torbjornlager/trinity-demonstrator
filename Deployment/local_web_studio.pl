:- module(local_web_studio, []).

/** <module> Web Prolog Studio on the nodes of a local Prolog Web

The nodes of a local Prolog Web (docs/LOCAL_WEB_PLAN.md §3) serve Web
Prolog Studio at /studio, and its node menu lists the nodes of the local
hub.

The page is this checkout's web/studio.html, found through the node's
asset root, with the host configuration the static build uses
(window.WEB_PROLOG_HOST) put first in its <head>. The configuration names
the local hub (localWebHub): WP_LOCAL_WEB_HUB, else this node. On the
home node itself the Studio runs on the browser node; on the other
nodes, on the node that served it.

This route is owner-local, as the discovery hub's POST /discovery/nominate
is: start_node.pl loads it when WP_LOCAL_WEB_HUB is set, which
Deployment/start_local_web.pl and the local web's launcher do.
swi-prolog-node has no /studio route yet (docs/EDITOR_UI_PLAN.md, Serving
and phase 7); when it has one, only the host configuration remains for
this module to add.

It also loads local_web_traffic.pl, so every node of a local web reports
its traffic to the home node and lets the pages of this machine read its
/call (slice 4).
*/

:- use_module(library(http/http_dispatch)).
:- use_module(library(json)).
:- use_module(library(readutil)).
:- use_module(local_web_traffic, []).
:- use_module(local_web_datamodel, []).

:- http_handler(root(studio), studio_page, [id(local_web_studio)]).

%!  studio_page(+Request) is det.
%
%   web/studio.html with the local web's host configuration.
studio_page(_Request) :-
    node_assets:node_asset_file('web/studio.html', File),
    read_file_to_string(File, Html0, [encoding(utf8)]),
    local_hub_url(Hub),
    host_bootstrap(_{localWebHub:Hub}, Bootstrap),
    (   sub_string(Html0, Before, _, After, "<head>")
    ->  sub_string(Html0, 0, Before, _, Head),
        sub_string(Html0, _, After, 0, Tail),
        atomics_to_string([Head, "<head>\n", Bootstrap, Tail], Html)
    ;   atomics_to_string([Bootstrap, Html0], Html)
    ),
    format("Content-type: text/html; charset=UTF-8~n"),
    format("Cache-Control: no-store~n~n"),
    format("~s", [Html]).

%   The script the static build writes (tools/package_demonstrator.py),
%   with `<` escaped so the JSON cannot close the script element.
host_bootstrap(Config, Script) :-
    with_output_to(string(Json0),
                   json_write_dict(current_output, Config, [width(0)])),
    split_string(Json0, "<", "", Parts),
    atomics_to_string(Parts, "\\u003c", Json),
    format(string(Script), "<script>window.WEB_PROLOG_HOST=~s;</script>~n", [Json]).

%!  local_hub_url(-Url) is det.
%
%   The home node's address: WP_LOCAL_WEB_HUB, else this node's own,
%   WP_PUBLIC_URL, else localhost on WP_PORT.
local_hub_url(Url) :-
    (   (   getenv('WP_LOCAL_WEB_HUB', Url0), Url0 \== ''
        ;   getenv('WP_PUBLIC_URL', Url0), Url0 \== ''
        )
    ->  atom_string(Url0, S0),
        (   string_concat(S, "/", S0) -> Url = S ; Url = S0 )
    ;   (   getenv('WP_PORT', Port), Port \== '' -> true ; Port = '3060' ),
        format(string(Url), "http://localhost:~w", [Port])
    ).
