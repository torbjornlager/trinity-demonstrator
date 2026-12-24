:- module(demonstrator_startup, [load_native/1]).
:- use_module(library(filesex)).
:- dynamic root/1.
:- prolog_load_context(directory, Root), assertz(root(Root)).

% The release tree is relocatable. Reuse the normal native origin checks.
load_native(user) :-
    ( current_prolog_flag(version, 110004), current_prolog_flag(threads, true)
    -> true
    ; throw(error(domain_error(runtime, threaded_swi_prolog_11_0_4), _))
    ),
    root(Root),
    directory_file_path(Root, native, Native),
    directory_file_path(Root, wasm, Wasm),
    directory_file_path(Root, 'tools/pinned_swi_bootstrap.pl', Bootstrap),
    setenv('TRINITY_PINNED_SWI_ROOT', Native),
    setenv('WP_ASSET_ROOT', Root),
    setenv('WP_WASM_SOURCE_DIR', Wasm),
    use_module(Bootstrap, []),
    pinned_swi_bootstrap:check_origins.
