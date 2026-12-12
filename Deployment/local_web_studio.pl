:- module(local_web_studio, []).

/** <module> Web Prolog Studio on the home node of a local Prolog Web

The home node of a local Prolog Web (docs/LOCAL_WEB_PLAN.md §3) serves
Web Prolog Studio at /studio. The Studio runs on the browser node, as it
does everywhere, and its node menu lists the nodes of the local hub.

The page is this checkout's web/studio.html, found through the node's
asset root, with the host configuration the static build uses
(window.WEB_PROLOG_HOST) put first in its <head>. The configuration names
this node as the local hub (localWebHub), which makes the browser node
the Studio's default and the hub's register its list of nodes.

This route is owner-local, as the discovery hub's POST /discovery/nominate
is: it is loaded by Deployment/start_local_web.pl and by nothing else.
swi-prolog-node has no /studio route yet (docs/EDITOR_UI_PLAN.md, Serving
and phase 7); when it has one, only the host configuration remains for
this module to add.
*/

:- use_module(library(http/http_dispatch)).
:- use_module(library(json)).
:- use_module(library(readutil)).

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
%   The home node's own address: WP_PUBLIC_URL, which
%   start_local_web.pl sets, else localhost on WP_PORT.
local_hub_url(Url) :-
    (   getenv('WP_PUBLIC_URL', Url0), Url0 \== ''
    ->  atom_string(Url0, S0),
        (   string_concat(S, "/", S0) -> Url = S ; Url = S0 )
    ;   (   getenv('WP_PORT', Port), Port \== '' -> true ; Port = '3060' ),
        format(string(Url), "http://localhost:~w", [Port])
    ).
