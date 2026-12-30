% Local feasibility fixture only. No listener is published outside the test network.
:- use_module(library(web_prolog)).
:- use_module(library(http/http_json)).
:- use_module(library(http/thread_httpd),[http_server/2]).
:- use_module(library(settings)).
:- use_module('/fixture/discovery_hub.pl').
:- use_module('/fixture/admin_owners.pl').
:- use_module('/fixture/discovery_admin.pl', []).
peer(Request) :-
    ( memberchk(path('/node_info'),Request)
    -> reply_json_dict(_{self_url:"http://localhost:3981", discovery_hubs:["https://n0.example.test"],
                         profile:isobase,auth:open,implementation:"Test peer",version:"0.1"})
    ; reply_json_dict(_{type:success,data:[_{}],more:false}) ).
main :-
    set_setting(http:public_scheme,https),set_setting(http:public_host,'n0.example.test'),
    set_setting(http:public_port,443),
    admin_owner_options(Owners),directory_source_file(File),
    node(3060,[profile(relation),auth(open),load_shared_db_file(File)|Owners]),
    set_seed([]),attach_discovery_hub(3060),
    discovery_admin:attach(3060, '/var/tmp/sites.json'),
    http_server(peer,[port(3981)]),
    set_registration_options([allow_unsafe_addresses(loopback)]),
    nominate('http://localhost:3981',Answer),
    set_registration_options([allow_unsafe_addresses(false)]),
    writeln(Answer), flush_output,
    thread_get_message(stop).
:- initialization(main,main).
