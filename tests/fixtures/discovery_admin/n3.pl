% Separate private node for testing the regular Admin Activity tab.
:- use_module(library(web_prolog)).
:- use_module(library(settings)).
:- use_module('/fixture/admin_owners.pl').
:- use_module('/fixture/browser_activity.pl', []).
:- initialization(main,main).
main :-
    set_setting(http:public_scheme,https),
    set_setting(http:public_host,'n3.example.test'),
    set_setting(http:public_port,443),
    admin_owner_options(Owners),
    node(3053,[profile(actor),auth(open)|Owners]),
    thread_get_message(stop).
