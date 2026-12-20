:- module(admin_owners, [admin_owner_options/1, admin_owner_options/2]).
:- use_module(library(apply)).

% Explicit owner grants are independent of public execution admission.
admin_owner_options(Options) :-
    ( getenv('WP_ADMIN_OWNERS', Value)
    -> split_string(Value, ",", " \t", Parts),
       exclude(==(""), Parts, Nonempty),
       maplist(atom_string, Owners, Nonempty)
    ; Owners = []
    ),
    admin_owner_options(Owners, Options).

admin_owner_options(Owners, Options) :-
    maplist(owner_option, Owners, Options).
owner_option(Owner, owner(Owner)).
