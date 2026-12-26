:- module(local_web_launcher, [
    local_web_folder/1,           % -Dir
    local_web_admin_token/1,      % -Token
    description_file/1,           % -File
    parse_description/3,          % +Text, -Nodes, -Errors
    apply_plan/3,                 % +Described, +Running, -Plan
    create_local_node/2,          % +Request, -Answer
    start_local_node/2,           % +Name, -Answer
    stop_local_node/2,            % +Name, -Answer
    restart_local_node/2,         % +Name, -Answer
    remove_local_node/2,          % +Name, -Answer
    save_description/2,           % +Text, -Answer
    apply_description/1,          % -Answer
    update_shared_db/3,           % +Name, +Text, -Answer
    local_node/2,                 % ?Name, ?Options
    local_node_status/2,          % ?Name, -Dict
    admin_request_check/4,        % +Request, +HomePort, +Token, -Result
    launch_environment/3,         % +Name, +Options, -Environment
    traffic_add/3,                % +Source, +Events, +Dropped
    traffic_since/3               % +After, -Last, -Events
]).

/** <module> The launcher of a local Prolog Web

The home node of a local Prolog Web (docs/LOCAL_WEB_PLAN.md §3, slices 2,
3 and 5) starts and stops other nodes on this machine. Each node is a
separate `swipl` process running Deployment/start_node.pl, as a node on
another machine would be.

The web is **described** in a Prolog file, `<folder>/local_web.pl`, with
one fact per node (plan §4):

    local_node(alpha, [port(3061), profile(actor),
                       description("Family relations"),
                       shared_db('nodes/alpha/shared_db.pl')]).

The description is a document: the hub page edits it as text, and Save
keeps the text as written, comments included. **Apply** compares the
description with what runs, and starts, stops or restarts nodes until
the two match (apply_plan/3). The home node applies it when it starts,
so the web comes back after a restart. The panel's Start and Remove
edit the description and apply it for one node; Stop and Start on a
described node only stop or start its process, so the network shows it
as described but not running until it runs again.

For each node the launcher:

  - starts the process with the node's settings from a fixed list of
    `WP_*` names (launch_environment/3), blanking every other setting
    start_node.pl reads, so that nothing of the home node's own
    configuration reaches it;
  - once the node answers /healthz, nominates it to the local hub under
    its name. The hub probes it and lists it as it would any node that
    opts in (plan §3.2): the node lists the hub in `discovery_hubs`;
  - watches the process, and when it exits tells the hub at once
    (discovery_hub:node_exited/1), a launcher-observed status (§3.4). A
    node that is no longer described leaves the hub's register then;
  - keeps its output in `<folder>/nodes/<name>/node.log`, and a shared
    database sent from the Studio in `<folder>/nodes/<name>/shared_db.pl`
    (plan §7).

It is reached only through `POST /local-web/admin/<action>` (plan §8),
never through /call. Every admin request must name the home node in its
Host header (localhost or a loopback address, with the home port), come
from the home node's own Origin, carry JSON, and carry the admin token
in an `X-Local-Web-Token` header. The token is generated on the first
start, kept in `<folder>/admin-token`, and printed in the console with
a link that carries it. The actions:

    status                       the nodes, what Apply would do, the next
                                 free name and port
    description                  the description's text and its errors
    save {text}                  keep a new description, without applying it
    apply                        make what runs match the description
    create {name, port, profile, description, shared_db, shared_db_text}
                                 describe a node and start it
    start {name}, stop {name}, restart {name}
    remove {name}                no longer describe the node, and stop it
    update_db {name, text}       restart a node with a new shared database
    log {name}                   the end of the node's log

**The first start** (slice 5): when the folder has no description yet,
the home node writes one with two ACTOR nodes, alpha and beta, on the
first two free ports, so a new local web has something to talk to. They
are ordinary facts: Remove, or deleting the lines, takes them away.

**The browser**: once up, the home node opens the admin link in the
browser, as `jupyter notebook` does, so nobody has to copy it from the
console. WP_LOCAL_WEB_OPEN=yes or no decides; by default it opens only
when the console is a terminal, so a node started by a script or a test
opens nothing.

The folder is WP_LOCAL_WEB_DIR, by default ~/.local-prolog-web, and the
ports WP_LOCAL_WEB_PORTS, by default 3061-3099.

This module is owner-local: Deployment/start_local_web.pl loads it, and
it uses the discovery hub of the same process (discovery_hub.pl).
*/

:- use_module(library(http/http_dispatch)).
:- use_module(library(http/http_json)).
:- use_module(library(http/http_open)).
:- use_module(library(process)).
:- use_module(library(socket)).
:- use_module(library(filesex)).
:- use_module(library(readutil)).
:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module(library(utf8)).
:- use_module(library(www_browser)).

:- dynamic
    description_text/1,           % the description, as text
    local_node/2,                 % Name, Options: the description's facts, in order
    node_process/2,               % Name, Pid
    started_with/2,               % Name, Options the running process was started with
    node_state/3,                 % Name, State, Detail
    node_hub_id/2,                % Name, Id in the hub's register
    stopping/1,                   % Name: a stop was asked for
    home/2,                       % Port, Url of the home node
    admin_token_cache/1,
    launcher_dir/1,
    report_token/2,               % Name, Token the node reports its traffic with
    traffic/2.                    % Seq, Event dict: the latest traffic

:- prolog_load_context(directory, Dir), asserta(launcher_dir(Dir)).

:- http_handler(root('local-web'/admin), admin_handler, [prefix, id(local_web_admin)]).
:- http_handler(root('local-web'/traffic), traffic_handler, [id(local_web_traffic)]).

:- multifile user:node_started_hook/1.
user:node_started_hook(Port) :-
    local_web_launcher:home_started(Port).

:- at_halt(local_web_launcher:stop_all).

profiles([isobase, isotope, actor]).

max_shared_db_bytes(262144).

max_traffic(2000).


                /*******************************
                *        THE HOME NODE         *
                *******************************/

%!  home_started(+Port) is det.
%
%   Called once the home node listens: remember its address, make sure
%   the folder and the admin token exist (and, on the first start, a
%   description with two nodes), print the links, open the admin link in
%   the browser, and bring the described web back.
home_started(Port) :-
    home_url(Port, Url),
    retractall(home(_, _)),
    assertz(home(Port, Url)),
    local_web_folder(Dir),
    local_web_admin_token(Token),
    format(atom(Admin), '~w/discovery-hub?token=~w', [Url, Token]),
    format("~nLocal Prolog Web~n"),
    format("  Studio:  ~w/studio~n", [Url]),
    format("  Network: ~w/discovery-hub~n", [Url]),
    format("  Admin:   ~w~n", [Admin]),
    format("  (the admin link starts and stops nodes on this machine: keep it to yourself)~n"),
    format("  Folder:  ~w~n", [Dir]),
    description_file(File),
    first_start(File, First),
    load_description(Errors),
    forall(member(E, Errors), report_description_error(File, E)),
    aggregate_all(count, local_node(_, _), Count),
    (   First == true, Count > 0
    ->  format("  First start: ~w describes ~D nodes to begin with~n", [File, Count])
    ;   true
    ),
    (   Count > 0
    ->  format("  Starting the ~D node(s) ~w describes~n", [Count, File])
    ;   true
    ),
    (   open_browser
    ->  format("  Opening the admin link in your browser~n"),
        open_in_browser(Admin)
    ;   true
    ),
    flush_output,
    apply_description(_).

%!  open_browser is semidet.
%
%   WP_LOCAL_WEB_OPEN=yes or no; otherwise only when the console is a
%   terminal, so that a home node started by a script or a test opens no
%   browser.
open_browser :-
    (   getenv('WP_LOCAL_WEB_OPEN', Value0), Value0 \== ''
    ->  downcase_atom(Value0, Value),
        memberchk(Value, [yes, true, '1', on])
    ;   stream_property(user_output, tty(true))
    ).

%   In a thread of its own: the browser may take its time, and the home
%   node goes on to start the described nodes.
open_in_browser(Url) :-
    thread_create(catch(www_open_url(Url), Error,
                        print_message(warning, local_web(no_browser(Error)))),
                  _, [detached(true), alias(local_web_open_browser)]).

:- multifile prolog:message//1.
prolog:message(local_web(no_browser(Error))) -->
    [ 'Could not open the browser (~p); open the admin link above.'-[Error] ].

%!  first_start(+File, -First) is det.
%
%   On the first start, when there is no description yet, write one that
%   describes two ACTOR nodes on the first two free ports (plan §11.5),
%   so a new local web has something to talk to.
first_start(File, First) :-
    (   exists_file(File)
    ->  First = false
    ;   first_description(Text),
        write_text(File, Text),
        First = true
    ).

first_description(Text) :-
    default_description(Header),
    port_range(Lo, Hi),
    findall(Port, limit(2, ( between(Lo, Hi, Port), port_free(Port) )), Ports),
    (   Ports = [P1, P2]
    ->  format(string(Text),
               "~s% Two nodes to begin with. Remove them on the hub page, or delete the\n\c
                % lines here and Save and apply.\n\n\c
                local_node(alpha, [port(~w), profile(actor), description(\"A first node\")]).\n\c
                local_node(beta, [port(~w), profile(actor), description(\"A second node\")]).\n",
               [Header, P1, P2])
    ;   Text = Header
    ).

report_description_error(File, error(Line, Reason, Detail)) :-
    format(user_error, "  ~w:~w: ~w ~w~n", [File, Line, Reason, Detail]).

home_url(Port, Url) :-
    (   getenv('WP_PUBLIC_URL', Url0), Url0 \== ''
    ->  atom_string(Url0, S0),
        ( string_concat(S, "/", S0) -> atom_string(Url, S) ; atom_string(Url, S0) )
    ;   format(atom(Url), 'http://localhost:~w', [Port])
    ).

%   The hub's own address, as nodes must list it in discovery_hubs.
hub_url(Url) :-
    catch(discovery_hub:hub_context(_, Url, _), _, fail),
    !.
hub_url(Url) :-
    home(_, Url).

%!  local_web_folder(-Dir) is det.
%
%   WP_LOCAL_WEB_DIR, else ~/.local-prolog-web; made on first use, for
%   this user only.
local_web_folder(Dir) :-
    (   getenv('WP_LOCAL_WEB_DIR', Dir0), Dir0 \== ''
    ->  true
    ;   Dir0 = '~/.local-prolog-web'
    ),
    expand_file_name(Dir0, [Dir1|_]),
    absolute_file_name(Dir1, Dir),
    (   exists_directory(Dir)
    ->  true
    ;   make_directory_path(Dir),
        catch(chmod(Dir, go-rwx), _, true)
    ).

%!  local_web_admin_token(-Token) is det.
%
%   The admin token: read from <folder>/admin-token, or made there on the
%   first start, readable by this user only.
local_web_admin_token(Token) :-
    admin_token_cache(Token),
    !.
local_web_admin_token(Token) :-
    local_web_folder(Dir),
    directory_file_path(Dir, 'admin-token', File),
    (   exists_file(File),
        read_file_to_string(File, Text0, []),
        split_string(Text0, "", " \t\r\n", [Text]),
        string_length(Text, Len), Len >= 32
    ->  atom_string(Token, Text)
    ;   crypto_n_random_bytes(24, Bytes),
        hex_bytes(Hex, Bytes),
        atom_string(Token, Hex),
        setup_call_cleanup(open(File, write, Out), format(Out, "~w~n", [Token]), close(Out)),
        catch(chmod(File, go-rwx), _, true)
    ),
    retractall(admin_token_cache(_)),
    assertz(admin_token_cache(Token)).

port_range(Lo, Hi) :-
    (   getenv('WP_LOCAL_WEB_PORTS', Text), Text \== '',
        split_string(Text, "-", " ", [LoS, HiS]),
        number_string(Lo, LoS), number_string(Hi, HiS),
        integer(Lo), integer(Hi), 0 < Lo, Lo =< Hi, Hi < 65536
    ->  true
    ;   Lo = 3061, Hi = 3099
    ).


                /*******************************
                *        THE DESCRIPTION       *
                *******************************/

%!  description_file(-File) is det.
description_file(File) :-
    local_web_folder(Dir),
    directory_file_path(Dir, 'local_web.pl', File).

default_description("\c
% The local Prolog Web on this machine (docs/LOCAL_WEB_PLAN.md, section 4).
%
% One local_node(Name, Options) fact per node. The home node starts the
% nodes described here when it starts, and Apply on the hub page makes
% what runs match this file. The options are port(Port), profile(Profile)
% (isobase, isotope or actor), description(Text) and shared_db(File), a
% Prolog file; a relative file name is in this folder. For example:
%
%   local_node(alpha, [port(3061), profile(actor),
%                      description(\"Family relations\"),
%                      shared_db('alpha_db.pl')]).

").

%!  load_description(-Errors) is det.
%
%   Read the description file, or make it, and describe the nodes it
%   describes without errors.
load_description(Errors) :-
    description_file(File),
    (   exists_file(File)
    ->  read_file_to_string(File, Text, [encoding(utf8)])
    ;   default_description(Text),
        write_text(File, Text)
    ),
    parse_description(Text, Nodes, Errors),
    with_mutex(local_web_launcher, set_description(Text, Nodes)).

set_description(Text, Nodes) :-
    retractall(description_text(_)),
    assertz(description_text(Text)),
    retractall(local_node(_, _)),
    forall(member(node(Name, Options, _, _), Nodes),
           assertz(local_node(Name, Options))).

write_text(File, Text) :-
    setup_call_cleanup(open(File, write, Out, [encoding(utf8)]),
                       write(Out, Text),
                       close(Out)).

current_description(Text) :-
    (   description_text(Text0)
    ->  Text = Text0
    ;   default_description(Text)
    ).

%!  parse_description(+Text, -Nodes, -Errors) is det.
%
%   Nodes are node(Name, Options, From, To), where From and To are the
%   character offsets of the fact in Text, its full stop and line end
%   included. Options are, in this order, port(Port), profile(Profile),
%   description(Atom) and shared_db(File), File absolute or ''. Errors
%   are error(Line, Reason, Detail); a fact with an error is not a node.
%   Reading stops at the first syntax error.
parse_description(Text, Nodes, Errors) :-
    setup_call_cleanup(open_string(Text, In),
                       read_terms(In, Text, Terms, SyntaxErrors),
                       close(In)),
    check_terms(Terms, [], [], Nodes, CheckErrors),
    append(CheckErrors, SyntaxErrors, Errors).

read_terms(In, Text, Terms, Errors) :-
    catch(read_term(In, Term, [subterm_positions(Pos), term_position(TermPos),
                               variable_names(_)]),
          Error, true),
    (   nonvar(Error)
    ->  syntax_error_info(Error, Line, Detail),
        Terms = [], Errors = [error(Line, syntax_error, Detail)]
    ;   Term == end_of_file
    ->  Terms = [], Errors = []
    ;   stream_position_data(line_count, TermPos, Line),
        position_range(Pos, From, To0),
        clause_end(Text, To0, To),
        Terms = [term(Term, Line, From, To)|Rest],
        read_terms(In, Text, Rest, Errors)
    ).

syntax_error_info(error(syntax_error(What), Context), Line, Detail) :-
    !,
    ( Context = stream(_, Line, _, _) -> true ; Line = 0 ),
    term_to_atom(What, Detail).
syntax_error_info(Error, 0, Detail) :-
    term_to_atom(Error, Detail).

position_range(From-To, From, To) :- !.
position_range(Pos, From, To) :-
    compound(Pos),
    arg(1, Pos, From),
    arg(2, Pos, To).

%   The offset just after the fact's full stop and the end of its line.
%   A comment after the full stop, on the same line, belongs to the fact.
clause_end(Text, To0, To) :-
    (   sub_string(Text, Dot, 1, _, "."), Dot >= To0
    ->  End0 is Dot + 1
    ;   string_length(Text, End0)
    ),
    (   sub_string(Text, End0, _, 0, Rest),
        sub_string(Rest, Nl, 1, _, "\n"),
        sub_string(Rest, 0, Nl, _, Tail),
        split_string(Tail, "", " \t", [Stripped]),
        ( Stripped == "" ; sub_string(Stripped, 0, 1, _, "%") )
    ->  To is End0 + Nl + 1
    ;   To = End0
    ).

check_terms([], _, _, [], []).
check_terms([term(Term, Line, From, To)|Terms], Names, Ports, Nodes, Errors) :-
    check_term(Term, Names, Ports, Result),
    (   Result = ok(Name, Options)
    ->  Nodes = [node(Name, Options, From, To)|Nodes1],
        memberchk(port(Port), Options),
        check_terms(Terms, [Name|Names], [Port|Ports], Nodes1, Errors)
    ;   Result = error(Reason, Detail),
        Errors = [error(Line, Reason, Detail)|Errors1],
        check_terms(Terms, Names, Ports, Nodes, Errors1)
    ).

%   Result is ok(Name, Options) or error(Reason, Detail).
check_term(Term, Names, Ports, Result) :-
    (   \+ ( compound(Term), Term = local_node(_, _) )
    ->  term_to_atom(Term, Detail), Result = error(not_a_local_node, Detail)
    ;   Term = local_node(Name, Options0),
        (   \+ valid_name(Name)
        ->  term_to_atom(Name, Detail), Result = error(bad_name, Detail)
        ;   memberchk(Name, Names)
        ->  Result = error(name_taken, Name)
        ;   \+ is_list(Options0)
        ->  term_to_atom(Options0, Detail), Result = error(options_not_a_list, Detail)
        ;   node_options(Options0, Ports, Result0),
            (   Result0 = ok(Options)
            ->  Result = ok(Name, Options)
            ;   Result = Result0
            )
        )
    ).

valid_name(Name) :-
    discovery_hub:node_name(Name),
    \+ discovery_hub:reserved_id(Name).

%   Result is ok(Options) or error(Reason, Detail).
node_options(Options0, Ports, Result) :-
    (   member(O, Options0), \+ known_option(O)
    ->  term_to_atom(O, Detail), Result = error(unknown_option, Detail)
    ;   \+ memberchk(port(_), Options0)
    ->  Result = error(missing_port, '')
    ;   memberchk(port(Port), Options0),
        (   \+ ( integer(Port), port_range(Lo, Hi), between(Lo, Hi, Port) )
        ->  term_to_atom(Port, Detail), Result = error(port_out_of_range, Detail)
        ;   memberchk(Port, Ports)
        ->  Result = error(port_taken, Port)
        ;   option_profile(Options0, Profile, R1),
            option_description(Options0, Description, R2),
            option_shared_db(Options0, SharedDb, R3),
            (   member(refused(Reason), [R1, R2, R3])
            ->  Result = error(Reason, '')
            ;   Result = ok([port(Port), profile(Profile), description(Description),
                             shared_db(SharedDb)])
            )
        )
    ).

known_option(port(_)).
known_option(profile(_)).
known_option(description(_)).
known_option(shared_db(_)).

option_profile(Options, Profile, Result) :-
    (   memberchk(profile(P), Options)
    ->  check_profile(P, Profile, Result)
    ;   Profile = actor, Result = ok
    ).

option_description(Options, Description, Result) :-
    (   memberchk(description(D), Options)
    ->  check_description(D, Description, Result)
    ;   Description = '', Result = ok
    ).

option_shared_db(Options, File, Result) :-
    (   memberchk(shared_db(F), Options), F \== ''
    ->  check_shared_db(F, File, Result)
    ;   File = '', Result = ok
    ).

%!  format_node(+Name, +Options, -Fact) is det.
%
%   The fact as the description writes it, with its full stop and line
%   end. A shared database in the folder is written relative to it.
format_node(Name, Options, Fact) :-
    option_value(port, Options, Port),
    option_value(profile, Options, Profile),
    option_value(description, Options, Description),
    option_value(shared_db, Options, SharedDb),
    format(string(Base), "port(~w), profile(~w)", [Port, Profile]),
    (   Description == ''
    ->  Parts1 = [Base]
    ;   atom_string(Description, DS),
        format(string(D), "description(~q)", [DS]),
        Parts1 = [Base, D]
    ),
    (   SharedDb == ''
    ->  Parts = Parts1
    ;   folder_relative(SharedDb, Relative),
        format(string(S), "shared_db(~q)", [Relative]),
        append(Parts1, [S], Parts)
    ),
    atomic_list_concat(Parts, ', ', OptionsText),
    format(string(Fact), "local_node(~q, [~w]).~n", [Name, OptionsText]).

folder_relative(File, Relative) :-
    local_web_folder(Dir),
    atom_concat(Dir, '/', Prefix),
    (   atom_concat(Prefix, Relative0, File)
    ->  Relative = Relative0
    ;   Relative = File
    ).

%   Edits of the description's text that keep the rest as written.
append_fact(Text0, Fact, Text) :-
    (   ( Text0 == "" ; string_concat(_, "\n", Text0) )
    ->  string_concat(Text0, Fact, Text)
    ;   atomics_to_string([Text0, "\n", Fact], Text)
    ).

replace_fact(Text0, Name, Fact, Text) :-
    parse_description(Text0, Nodes, _),
    memberchk(node(Name, _, From, To), Nodes),
    sub_string(Text0, 0, From, _, Before),
    sub_string(Text0, To, _, 0, After),
    atomics_to_string([Before, Fact, After], Text).

%   Keep a new text: parse it, and refuse it if it has errors.
store_description(Text, Answer) :-
    parse_description(Text, Nodes, Errors),
    (   Errors \== []
    ->  Answer = refused(invalid_description, Errors)
    ;   description_file(File),
        write_text(File, Text),
        set_description(Text, Nodes),
        Answer = ok
    ).


                /*******************************
                *       DESCRIBING A NODE      *
                *******************************/

%!  create_local_node(+Request, -Answer) is det.
%
%   Request is a dict with the optional keys name, port, profile,
%   description, shared_db and shared_db_text: a shared database as text,
%   kept as <folder>/nodes/<name>/shared_db.pl. The node is added to the
%   description and started. Answer is starting(Name, Port) or
%   refused(Reason).
create_local_node(Request, Answer) :-
    with_mutex(local_web_launcher, create_(Request, Answer0)),
    (   Answer0 = starting(Name, _)
    ->  launch(Name, Answer1),
        ( Answer1 == ok -> Answer = Answer0 ; Answer = Answer1 )
    ;   Answer = Answer0
    ).

create_(Request, Answer) :-
    (   \+ hub_url(_)
    ->  Answer = refused(hub_not_running)
    ;   request_name(Request, Name, R1),
        request_port(Request, Port, R2),
        request_profile(Request, Profile, R3),
        request_description(Request, Description, R4),
        request_shared_db_text(Request, DbText, R6),
        (   DbText == none
        ->  request_shared_db(Request, SharedDb, R5)
        ;   R5 = ok
        ),
        (   member(R, [R1, R2, R3, R4, R5, R6]), R \== ok
        ->  Answer = R
        ;   (   DbText == none
            ->  true
            ;   write_node_shared_db(Name, DbText, SharedDb)
            ),
            Options = [port(Port), profile(Profile), description(Description), shared_db(SharedDb)],
            format_node(Name, Options, Fact),
            current_description(Text0),
            append_fact(Text0, Fact, Text),
            store_description(Text, Stored),
            (   Stored == ok
            ->  set_state(Name, stopped, ''),
                Answer = starting(Name, Port)
            ;   Answer = refused(invalid_description)
            )
        )
    ).

request_value(Request, Key, Value) :-
    is_dict(Request),
    get_dict(Key, Request, Value0),
    Value0 \== null,
    \+ Value0 == "",
    \+ Value0 == '',
    Value = Value0.

request_name(Request, Name, Result) :-
    (   request_value(Request, name, Text)
    ->  (   text_atom(Text, Name),
            valid_name(Name)
        ->  ( local_node(Name, _) -> Result = refused(name_taken) ; Result = ok )
        ;   Result = refused(bad_name)
        )
    ;   next_name(Name),
        Result = ok
    ).

next_name(Name) :-
    between(1, inf, K),
    format(atom(Name), 'node~w', [K]),
    \+ local_node(Name, _),
    \+ node_process(Name, _),
    !.

request_port(Request, Port, Result) :-
    port_range(Lo, Hi),
    (   request_value(Request, port, Value)
    ->  (   ( integer(Value) -> Port = Value ; text_number(Value, Port), integer(Port) )
        ->  (   \+ between(Lo, Hi, Port)
            ->  Result = refused(port_out_of_range)
            ;   port_described(Port)
            ->  Result = refused(port_taken)
            ;   \+ port_free(Port)
            ->  Result = refused(port_in_use)
            ;   Result = ok
            )
        ;   Result = refused(bad_port)
        )
    ;   next_port(Port)
    ->  Result = ok
    ;   Result = refused(no_free_port)
    ).

next_port(Port) :-
    port_range(Lo, Hi),
    between(Lo, Hi, Port),
    \+ port_described(Port),
    port_free(Port),
    !.

port_described(Port) :-
    (   local_node(_, Options)
    ;   started_with(_, Options)
    ),
    memberchk(port(Port), Options),
    !.

%   Nothing listens on Port: it can be bound on every interface, as the
%   node binds it (with reuseaddr, so a closed connection still waiting
%   out its TIME_WAIT does not count), and nothing answers on loopback.
port_free(Port) :-
    catch(setup_call_cleanup(tcp_socket(Socket),
                             ( tcp_setopt(Socket, reuseaddr), tcp_bind(Socket, Port) ),
                             tcp_close_socket(Socket)),
          _, fail),
    \+ catch(setup_call_cleanup(tcp_connect('127.0.0.1':Port, Stream, []),
                                true,
                                close(Stream)),
             _, fail).

request_profile(Request, Profile, Result) :-
    (   request_value(Request, profile, Text)
    ->  check_profile(Text, Profile, Result)
    ;   Profile = actor,
        Result = ok
    ).

check_profile(Text, Profile, Result) :-
    (   text_atom(Text, Profile0),
        downcase_atom(Profile0, Profile),
        profiles(Profiles),
        memberchk(Profile, Profiles)
    ->  Result = ok
    ;   Result = refused(bad_profile)
    ).

request_description(Request, Description, Result) :-
    (   request_value(Request, description, Text)
    ->  check_description(Text, Description, Result)
    ;   Description = '',
        Result = ok
    ).

check_description(Text, Description, Result) :-
    (   ( string(Text) ; atom(Text) ),
        atom_string(Description, Text),
        atom_length(Description, Len), Len =< 160,
        atom_codes(Description, Codes),
        \+ ( member(C, Codes), C < 32 )
    ->  Result = ok
    ;   Result = refused(bad_description)
    ).

%   A Prolog file on this machine; a relative path is in the folder.
request_shared_db(Request, File, Result) :-
    (   request_value(Request, shared_db, Text)
    ->  check_shared_db(Text, File, Result)
    ;   File = '',
        Result = ok
    ).

check_shared_db(Text, File, Result) :-
    (   ( string(Text) ; atom(Text) ),
        atom_string(Path0, Text),
        expand_file_name(Path0, [Path1|_]),
        local_web_folder(Dir),
        absolute_file_name(Path1, File, [relative_to(Dir)])
    ->  (   \+ file_name_extension(_, pl, File)
        ->  Result = refused(shared_db_not_prolog)
        ;   \+ exists_file(File)
        ->  Result = refused(no_such_file)
        ;   Result = ok
        )
    ;   Result = refused(bad_shared_db)
    ).

%   A shared database sent as text (the Studio's document, plan §7).
request_shared_db_text(Request, Text, Result) :-
    (   is_dict(Request), get_dict(shared_db_text, Request, Value), Value \== null
    ->  check_shared_db_text(Value, Text, Result)
    ;   Text = none, Result = ok
    ).

check_shared_db_text(Value, Text, Result) :-
    max_shared_db_bytes(Max),
    (   string(Value), string_length(Value, Len), Len =< Max
    ->  Text = Value, Result = ok
    ;   string(Value)
    ->  Text = none, Result = refused(shared_db_too_large)
    ;   Text = none, Result = refused(bad_shared_db)
    ).

write_node_shared_db(Name, Text, File) :-
    node_folder(Name, Dir),
    directory_file_path(Dir, 'shared_db.pl', File),
    write_text(File, Text).

text_atom(Text, Atom) :-
    ( atom(Text) -> Atom = Text ; string(Text), atom_string(Atom, Text) ).

text_number(Text, Number) :-
    ( string(Text) ; atom(Text) ),
    catch(number_string(Number, Text), _, fail).


                /*******************************
                *      STARTING A PROCESS      *
                *******************************/

%!  launch_environment(+Name, +Options, -Environment) is det.
%
%   The settings a node is started with: its own, from a fixed list, and
%   every other setting start_node.pl reads blanked, which it takes as
%   unset. WP_CONFIG is blanked too, and the node runs in its own folder,
%   so no config file of the home node applies.
launch_environment(Name, Options, Environment) :-
    hub_url(Hub),
    option_value(port, Options, Port),
    option_value(profile, Options, Profile),
    option_value(description, Options, Description),
    option_value(shared_db, Options, SharedDb),
    format(atom(Url), 'http://localhost:~w', [Port]),
    local_web_page_origins(PageOrigins),
    node_report_token(Name, ReportToken),
    ( current_predicate(user:one_of/4)
    -> user:one_of('WP_LANGUAGES', [portable,swi,both], both, Languages)
    ;  Languages = both ),
    Own = [ 'WP_LANGUAGES'=Languages,
            'WP_PORT'=Port,
            'WP_PUBLIC_URL'=Url,
            'WP_PROFILE'=Profile,
            'WP_AUTH'=open,
            'WP_ACK_PUBLIC'=yes,
            'WP_IP_ALLOWLIST'='127.0.0.0/8',
            'WP_DISCOVERY_HUBS'=Hub,
            'WP_LOCAL_WEB_HUB'=Hub,
            'WP_DESCRIPTION'=Description,
            'WP_SHARED_DB_FILE'=SharedDb,
            'WP_DRAIN_GRACE_SECONDS'='1',
            'WP_LOCAL_NODE_NAME'=Name,
            'WP_WS_ALLOWED_ORIGINS'=PageOrigins,
            'WP_LOCAL_WEB_REPORT_TOKEN'=ReportToken
          ],
    start_node_settings(Names),
    findall(N='', ( member(N, Names), \+ memberchk(N=_, Own) ), Blank),
    append(Own, Blank, Environment).

%   The browser node runs in the home node's Studio, and in each node's
%   own Studio: let the pages of every port this local web may use open
%   the node's WebSocket, as the node's own pages may. The node matches
%   origins exactly, so each is listed; a node added later is covered
%   without restarting the others.
local_web_page_origins(Origins) :-
    (   home(Home, _)
    ->  true
    ;   hub_url(Hub), url_port_number(Hub, Home)
    ->  true
    ;   Home = 3060
    ),
    port_range(Lo, Hi),
    findall(Port, ( Port = Home ; between(Lo, Hi, Port), Port =\= Home ), Ports),
    findall(Origin,
            ( member(Port, Ports),
              member(Host, [localhost, '127.0.0.1']),
              format(atom(Origin), 'http://~w:~w', [Host, Port])
            ),
            List),
    atomic_list_concat(List, ',', Origins).

url_port_number(Url, Port) :-
    atom_string(Url, S),
    split_string(S, ":/", "", Parts),
    reverse(Parts, Rev),
    member(P, Rev), P \== "",
    number_string(Port, P),
    !.

%   A token per node, for its traffic reports; made when it is first started.
node_report_token(Name, Token) :-
    (   report_token(Name, Token0)
    ->  Token = Token0
    ;   crypto_n_random_bytes(16, Bytes),
        hex_bytes(Hex, Bytes),
        atom_string(Token, Hex),
        assertz(report_token(Name, Token))
    ).

option_value(Key, Options, Value) :-
    Term =.. [Key, Value],
    memberchk(Term, Options).

%   Every WP_ setting named in start_node.pl, and WP_CONFIG.
start_node_settings(Names) :-
    start_node_file(File),
    read_file_to_string(File, Text, []),
    string_codes(Text, Codes),
    setting_names(Codes, Names0),
    sort(['WP_CONFIG'|Names0], Names).

setting_names([], []).
setting_names([0'\', 0'W, 0'P, 0'_|Cs], [Name|Names]) :-
    setting_chars(Cs, Chars, Rest),
    Chars \== [],
    Rest = [0'\'|Rest1],
    !,
    atom_codes(Name, [0'W, 0'P, 0'_|Chars]),
    setting_names(Rest1, Names).
setting_names([_|Cs], Names) :-
    setting_names(Cs, Names).

setting_chars([C|Cs], [C|Chars], Rest) :-
    ( code_type(C, upper) ; code_type(C, digit) ; C == 0'_ ),
    !,
    setting_chars(Cs, Chars, Rest).
setting_chars(Rest, [], Rest).

start_node_file(File) :-
    launcher_dir(Dir),
    directory_file_path(Dir, '../../Deployment/start_node.pl', File0),
    absolute_file_name(File0, File).

node_folder(Name, Dir) :-
    local_web_folder(Root),
    atomic_list_concat([Root, nodes, Name], /, Dir),
    make_directory_path(Dir).

node_log(Name, File) :-
    node_folder(Name, Dir),
    directory_file_path(Dir, 'node.log', File).

%!  launch(+Name, -Answer) is det.
%
%   Start the described node Name: ok, or refused(Reason).
launch(Name, Answer) :-
    with_mutex(local_web_launcher, launch_(Name, Answer)).

launch_(Name, Answer) :-
    (   \+ local_node(Name, _)
    ->  Answer = refused(no_such_node)
    ;   node_process(Name, _)
    ->  Answer = refused(already_running)
    ;   local_node(Name, Options),
        option_value(port, Options, Port),
        \+ port_free(Port)
    ->  set_state(Name, failed, 'its port is in use'),
        Answer = refused(port_in_use)
    ;   local_node(Name, Options),
        launch_environment(Name, Options, Environment),
        node_folder(Name, Dir),
        node_log(Name, LogFile),
        start_node_file(StartNode),
        current_prolog_flag(executable, Exe),
        get_time(Now),
        format_time(atom(Stamp), '%FT%T%z', Now),
        catch(( setup_call_cleanup(
                    open(LogFile, append, Log),
                    ( format(Log, "~n--- ~w: starting ~w ---~n", [Stamp, Name]),
                      flush_output(Log),
                      process_create(Exe, [StartNode],
                                     [ cwd(Dir), environment(Environment),
                                       stdin(null), stdout(stream(Log)), stderr(stream(Log)),
                                       process(Pid)
                                     ])
                    ),
                    close(Log)),
                Started = true ),
              Error,
              ( print_message(warning, Error), Started = false ))
    ->  (   Started == true
        ->  retractall(stopping(Name)),
            assertz(node_process(Name, Pid)),
            retractall(started_with(Name, _)),
            assertz(started_with(Name, Options)),
            set_state(Name, starting, ''),
            thread_create(watch(Name, Pid), _, [detached(true)]),
            option_value(port, Options, Port),
            format(atom(Url), 'http://localhost:~w', [Port]),
            thread_create(register_when_up(Name, Pid, Url), _, [detached(true)]),
            Answer = ok
        ;   set_state(Name, failed, 'the process could not be started'),
            Answer = refused(cannot_start)
        )
    ;   Answer = refused(cannot_start)
    ).

set_state(Name, State, Detail) :-
    retractall(node_state(Name, _, _)),
    assertz(node_state(Name, State, Detail)).

%   Wait for the node to answer, then ask the hub to list it under its name.
register_when_up(Name, Pid, Url) :-
    atom_concat(Url, '/healthz', Health),
    (   wait_until_up(Health, Name, Pid, 240)
    ->  catch(discovery_hub:nominate(Url, [id(Name)], Answer), E,
              ( print_message(warning, E), Answer = refused(internal_error) )),
        with_mutex(local_web_launcher, registered(Name, Pid, Answer))
    ;   true
    ).

registered(Name, Pid, Answer) :-
    (   \+ node_process(Name, Pid)
    ->  true                              % it has gone again
    ;   Answer = listed(Id)
    ->  retractall(node_hub_id(Name, _)),
        assertz(node_hub_id(Name, Id)),
        set_state(Name, running, ''),
        catch(discovery_hub:probe_node(Id), _, true)
    ;   answer_text(Answer, Text),
        set_state(Name, not_listed, Text)
    ).

wait_until_up(Health, Name, Pid, Tries) :-
    Tries > 0,
    node_process(Name, Pid),
    (   catch(setup_call_cleanup(
                  http_open(Health, In, [status_code(Code), timeout(2)]),
                  true,
                  close(In)),
              _, fail),
        Code == 200
    ->  true
    ;   sleep(0.25),
        Tries1 is Tries - 1,
        wait_until_up(Health, Name, Pid, Tries1)
    ).

%   The process's life: when it exits, say so in the log and to the hub.
%   A node that is no longer described is forgotten, and leaves the hub's
%   register.
watch(Name, Pid) :-
    catch(process_wait(Pid, Status), _, Status = unknown),
    with_mutex(local_web_launcher,
               ( retractall(node_process(Name, Pid)),
                 retractall(started_with(Name, _)),
                 (   retract(stopping(Name))
                 ->  State = stopped, Detail = ''
                 ;   State = exited, exit_text(Status, Detail)
                 ),
                 (   local_node(Name, _)
                 ->  set_state(Name, State, Detail),
                     Forget = false
                 ;   retractall(node_state(Name, _, _)),
                     Forget = true
                 ),
                 ( node_hub_id(Name, Id) -> true ; Id = none ),
                 ( Forget == true -> retractall(node_hub_id(Name, _)) ; true )
               )),
    catch(( node_log(Name, LogFile),
            setup_call_cleanup(open(LogFile, append, Log),
                               format(Log, "--- ~w: ~w ---~n", [Name, Status]),
                               close(Log)) ),
          _, true),
    (   Id == none
    ->  true
    ;   Forget == true
    ->  catch(discovery_hub:deregister_node(Id), _, true)
    ;   catch(discovery_hub:node_exited(Id), _, true)
    ).

exit_text(exit(Code), Text) :- !, format(atom(Text), 'exit code ~w', [Code]).
exit_text(killed(Signal), Text) :- !, format(atom(Text), 'killed by signal ~w', [Signal]).
exit_text(Status, Text) :- term_to_atom(Status, Text).

answer_text(Answer, Text) :-
    (   Answer =.. [Kind, Reason], atomic(Reason)
    ->  format(atom(Text), '~w: ~w', [Kind, Reason])
    ;   term_to_atom(Answer, Text)
    ).


                /*******************************
                *     STOP, RESTART, REMOVE    *
                *******************************/

%!  start_local_node(+Name, -Answer) is det.
%
%   Start a described node that does not run.
start_local_node(Name, Answer) :-
    launch(Name, Answer0),
    ( Answer0 == ok -> Answer = starting(Name) ; Answer = Answer0 ).

%!  stop_local_node(+Name, -Answer) is det.
%
%   Ask the node's process to drain and exit (SIGTERM), and kill it if it
%   is still there ten seconds later. A described node stays described.
stop_local_node(Name, Answer) :-
    with_mutex(local_web_launcher, stop_(Name, Answer)).

stop_(Name, Answer) :-
    (   node_process(Name, Pid)
    ->  ( stopping(Name) -> true ; assertz(stopping(Name)) ),
        set_state(Name, stopping, ''),
        catch(process_kill(Pid, term), _, true),
        thread_create(kill_if_still_there(Name, Pid, 10), _, [detached(true)]),
        Answer = stopping(Name)
    ;   local_node(Name, _)
    ->  Answer = refused(not_running)
    ;   Answer = refused(no_such_node)
    ).

kill_if_still_there(Name, Pid, Seconds) :-
    (   wait_for_exit(Name, Pid, Seconds)
    ->  true
    ;   catch(process_kill(Pid, kill), _, true)
    ).

wait_for_exit(Name, Pid, Seconds) :-
    Tries is Seconds * 10,
    between(1, Tries, _),
    (   node_process(Name, Pid)
    ->  sleep(0.1), fail
    ;   !
    ).

wait_for_any_exit(Name, Seconds) :-
    (   node_process(Name, Pid)
    ->  wait_for_exit(Name, Pid, Seconds)
    ;   true
    ).

%!  restart_local_node(+Name, -Answer) is det.
%
%   Stop the node if it runs, then start it again with the options the
%   description gives it. The restart runs in its own thread; Answer is
%   restarting(Name) or refused(Reason).
restart_local_node(Name, Answer) :-
    (   \+ local_node(Name, _)
    ->  Answer = refused(no_such_node)
    ;   restart_(Name),
        Answer = restarting(Name)
    ).

%   The stop is asked for at once, so that the status says "stopping";
%   waiting for the exit and starting again run in their own thread.
restart_(Name) :-
    stop_local_node(Name, _),
    thread_create(launch_after_exit(Name), _, [detached(true)]).

launch_after_exit(Name) :-
    (   wait_for_any_exit(Name, 15)
    ->  launch(Name, _)
    ;   true
    ).

%!  remove_local_node(+Name, -Answer) is det.
%
%   Take the node out of the description and stop it; once it has
%   stopped it leaves the hub's register. Its folder and log stay.
remove_local_node(Name, Answer) :-
    with_mutex(local_web_launcher, remove_(Name, Answer0)),
    (   Answer0 == ok
    ->  ( node_process(Name, _) -> stop_local_node(Name, _) ; forget_stopped(Name) ),
        Answer = removed(Name)
    ;   Answer = Answer0
    ).

remove_(Name, Answer) :-
    (   \+ local_node(Name, _)
    ->  Answer = refused(no_such_node)
    ;   current_description(Text0),
        replace_fact(Text0, Name, "", Text),
        store_description(Text, Stored),
        ( Stored == ok -> Answer = ok ; Answer = refused(invalid_description) )
    ).

%   A node that no longer runs nor is described: forget it, and take it
%   out of the hub's register.
forget_stopped(Name) :-
    with_mutex(local_web_launcher,
               ( retractall(node_state(Name, _, _)),
                 ( retract(node_hub_id(Name, Id)) -> true ; Id = none ) )),
    ( Id == none -> true ; catch(discovery_hub:deregister_node(Id), _, true) ).

stop_all :-
    forall(node_process(_, Pid), catch(process_kill(Pid, term), _, true)).


                /*******************************
                *     SAVE, APPLY, DATABASES   *
                *******************************/

%!  save_description(+Text, -Answer) is det.
%
%   Keep Text as the description, without starting or stopping anything:
%   saved(Plan), with what Apply would do, or
%   refused(invalid_description, Errors).
save_description(Text, Answer) :-
    with_mutex(local_web_launcher, store_description(Text, Stored)),
    (   Stored == ok
    ->  current_plan(Plan),
        Answer = saved(Plan)
    ;   Answer = Stored
    ).

%!  apply_plan(+Described, +Running, -Plan) is det.
%
%   Described and Running are lists of Name-Options: the description,
%   and the nodes that run with the options they were started with. Plan
%   is what makes them match: stop(Name) for each running node that is
%   not described, start(Name) for each described node that does not
%   run, and restart(Name) for each that runs with other options.
apply_plan(Described, Running, Plan) :-
    findall(stop(Name),
            ( member(Name-_, Running), \+ memberchk(Name-_, Described) ),
            Stops),
    findall(Action,
            ( member(Name-Options, Described),
              (   memberchk(Name-Was, Running)
              ->  Was \== Options, Action = restart(Name)
              ;   Action = start(Name)
              ) ),
            Others),
    append(Stops, Others, Plan).

current_plan(Plan) :-
    findall(N-O, local_node(N, O), Described),
    findall(N-O, ( node_process(N, _), \+ stopping(N), started_with(N, O) ), Running),
    apply_plan(Described, Running, Plan).

%!  apply_description(-Answer) is det.
%
%   Make what runs match the description: applied(Plan). Each action is
%   asked for before the answer, so a status read after it shows the
%   nodes starting or stopping.
apply_description(applied(Plan)) :-
    with_mutex(local_web_launcher, current_plan(Plan)),
    forall(member(Action, Plan), apply_action(Action)).

apply_action(stop(Name)) :-
    stop_local_node(Name, _).
apply_action(start(Name)) :-
    (   node_process(Name, _)               % still stopping: start it once it has gone
    ->  thread_create(launch_after_exit(Name), _, [detached(true)])
    ;   launch(Name, _)
    ).
apply_action(restart(Name)) :-
    restart_(Name).

%!  update_shared_db(+Name, +Text, -Answer) is det.
%
%   Restart the described node Name with Text as its shared database,
%   kept as <folder>/nodes/<name>/shared_db.pl (plan §7).
update_shared_db(Name, Value, Answer) :-
    with_mutex(local_web_launcher, update_shared_db_(Name, Value, Answer0)),
    (   Answer0 == ok
    ->  restart_local_node(Name, Answer)
    ;   Answer = Answer0
    ).

update_shared_db_(Name, Value, Answer) :-
    (   \+ local_node(Name, _)
    ->  Answer = refused(no_such_node)
    ;   check_shared_db_text(Value, _, Result), Result \== ok
    ->  Answer = Result
    ;   check_shared_db_text(Value, Text, ok),
        write_node_shared_db(Name, Text, File),
        local_node(Name, Options0),
        (   option_value(shared_db, Options0, File)
        ->  Answer = ok
        ;   select(shared_db(_), Options0, shared_db(File), Options),
            format_node(Name, Options, Fact),
            current_description(Text0),
            replace_fact(Text0, Name, Fact, Text1),
            store_description(Text1, Stored),
            ( Stored == ok -> Answer = ok ; Answer = refused(invalid_description) )
        )
    ).


                /*******************************
                *            STATUS            *
                *******************************/

%!  local_node_status(?Name, -Dict) is nondet.
%
%   The described nodes, then the nodes that run but are no longer
%   described.
local_node_status(Name, Status) :-
    (   local_node(Name, Options),
        Described = true
    ;   started_with(Name, Options),
        \+ local_node(Name, _),
        Described = false
    ),
    option_value(port, Options, Port),
    option_value(profile, Options, Profile),
    option_value(description, Options, Description),
    option_value(shared_db, Options, SharedDb0),
    ( SharedDb0 == '' -> SharedDb = '' ; folder_relative(SharedDb0, SharedDb) ),
    format(atom(Url), 'http://localhost:~w', [Port]),
    ( node_state(Name, State, Detail) -> true ; State = stopped, Detail = '' ),
    ( node_process(Name, Pid) -> PidValue = Pid, Running = true ; PidValue = null, Running = false ),
    ( node_hub_id(Name, Id) -> IdValue = Id ; IdValue = null ),
    (   Described == true, started_with(Name, Was), Was \== Options
    ->  Changed = true
    ;   Changed = false
    ),
    Status = _{name:Name, port:Port, url:Url, profile:Profile, description:Description,
               shared_db:SharedDb, state:State, detail:Detail, pid:PidValue, hub_id:IdValue,
               described:Described, running:Running, changed:Changed}.

status_reply(Reply) :-
    findall(S, local_node_status(_, S), Nodes),
    port_range(Lo, Hi),
    next_name(Name),
    ( next_port(Port) -> true ; Port = null ),
    local_web_folder(Dir),
    description_file(File),
    profiles(Profiles),
    current_plan(Plan),
    maplist(plan_json, Plan, Pending),
    Reply = _{nodes:Nodes, ports:[Lo, Hi], next:_{name:Name, port:Port},
              profiles:Profiles, folder:Dir, file:File, pending:Pending}.

plan_json(Action, _{action:Kind, name:Name}) :-
    Action =.. [Kind, Name].

error_json(error(Line, Reason, Detail), _{line:Line, reason:Reason, detail:DetailText}) :-
    ( atomic(Detail) -> DetailText = Detail ; term_to_atom(Detail, DetailText) ).

description_reply(Reply) :-
    current_description(Text),
    parse_description(Text, _, Errors),
    maplist(error_json, Errors, ErrorsJson),
    description_file(File),
    Reply = _{answer:description, text:Text, file:File, errors:ErrorsJson}.

%   The end of the node's log, at most Max bytes, as text.
log_tail(Name, Max, Text) :-
    node_log(Name, File),
    (   exists_file(File)
    ->  size_file(File, Size),
        Start is max(0, Size - Max),
        setup_call_cleanup(open(File, read, In, [type(binary)]),
                           ( seek(In, Start, bof, _), read_stream_to_codes(In, Bytes0) ),
                           close(In)),
        drop_continuation(Bytes0, Bytes),
        (   phrase(utf8_codes(Codes), Bytes)
        ->  string_codes(Text, Codes)
        ;   string_codes(Text, Bytes)
        )
    ;   Text = ""
    ).

drop_continuation([B|Bs], Rest) :- B >= 0x80, B < 0xC0, !, drop_continuation(Bs, Rest).
drop_continuation(Bs, Bs).


                /*******************************
                *            TRAFFIC           *
                *******************************/

%!  traffic_add(+Source, +Events, +Dropped) is det.
%
%   Keep the events a node reported (local_web_traffic.pl): terms
%   event(From, To, Kind, Dir, TimeMs, What, Extra), TimeMs to the
%   microsecond (a float, or an integer from an older node), What being what
%   the message carries ('' for nothing), Extra a dict of an actor event's
%   further parts (layer, fromActor, toActor, name, arg), or _{}. Older nodes
%   report event/6 or event/5, without them. Only the latest max_traffic/1
%   are kept.
traffic_add(Source, Events, Dropped) :-
    with_mutex(local_web_traffic_store,
               ( forall(( member(Event, Events), event_parts(Event, From, To, Kind, Dir, T, What, Extra) ),
                        ( flag(local_web_traffic_store, Seq0, Seq0 + 1),
                          Seq is Seq0 + 1,
                          put_dict(Extra, _{seq:Seq, from:From, to:To, kind:Kind, dir:Dir, t:T,
                                            what:What, source:Source}, Stored),
                          assertz(traffic(Seq, Stored)) )),
                 (   Dropped > 0
                 ->  flag(local_web_traffic_dropped, D, D + Dropped)
                 ;   true
                 ),
                 prune_traffic )).

event_parts(event(From, To, Kind, Dir, T, What, Extra), From, To, Kind, Dir, T, What, Extra) :-
    is_dict(Extra).
event_parts(event(From, To, Kind, Dir, T, What), From, To, Kind, Dir, T, What, _{}).
event_parts(event(From, To, Kind, Dir, T), From, To, Kind, Dir, T, '', _{}).

prune_traffic :-
    max_traffic(Max),
    flag(local_web_traffic_store, Last, Last),
    Keep is Last - Max,
    forall(( traffic(S, _), S =< Keep ), retractall(traffic(S, _))).

%!  traffic_since(+After, -Last, -Events) is det.
traffic_since(After, Last, Events) :-
    flag(local_web_traffic_store, Last, Last),
    findall(E, ( traffic(S, E), S > After ), Events).

%   POST: a node's report, with its report token. GET ?after=N: the
%   events since N, for the hub page. Both from this machine only.
traffic_handler(Request) :-
    (   \+ loopback_request(Request)
    ->  reply_json_dict(_{answer:refused, reason:bad_host}, [status(403)])
    ;   memberchk(method(post), Request)
    ->  traffic_report(Request)
    ;   memberchk(method(get), Request)
    ->  (   memberchk(search(Search), Request), memberchk(after=A, Search),
            catch(atom_number(A, After), _, fail), integer(After)
        ->  true
        ;   After = 0
        ),
        traffic_since(After, Last, Events),
        flag(local_web_traffic_dropped, Dropped, Dropped),
        reply_json_dict(_{last:Last, events:Events, dropped:Dropped})
    ;   reply_json_dict(_{answer:refused, reason:method_not_allowed}, [status(405)])
    ).

loopback_request(Request) :-
    memberchk(host(Host), Request),
    loopback_name(Host),
    (   memberchk(peer(Peer), Request)
    ->  loopback_peer(Peer)
    ;   true
    ).

loopback_peer(ip(127, _, _, _)) :- !.
loopback_peer(ip(0, 0, 0, 0, 0, 0, 0, 1)) :- !.
loopback_peer(ip(0, 0, 0, 0, 0, 0xffff, A, _)) :- A >> 8 =:= 127.

traffic_report(Request) :-
    (   memberchk(x_local_web_report(Given), Request),
        atom_string(Given, GivenS),
        report_token(Name, Token), atom_string(Token, GivenS)
    ->  (   catch(http_read_json_dict(Request, Data), _, fail),
            is_dict(Data),
            get_dict(events, Data, Json), is_list(Json)
        ->  ( get_dict(dropped, Data, Dropped), integer(Dropped) -> true ; Dropped = 0 ),
            include(valid_event, Json, Valid),
            maplist(json_event, Valid, Events),
            traffic_add(Name, Events, Dropped),
            reply_json_dict(_{answer:ok})
        ;   reply_json_dict(_{answer:refused, reason:bad_request}, [status(400)])
        )
    ;   reply_json_dict(_{answer:refused, reason:bad_token}, [status(403)])
    ).

valid_event(E) :-
    is_dict(E),
    forall(member(K, [from, to, kind, dir]),
           ( get_dict(K, E, V), string(V), string_length(V, L), L =< 200 )),
    get_dict(dir, E, Dir), memberchk(Dir, ["req", "rep"]),
    get_dict(t, E, T), number(T),
    forall(member(K, [what, layer, fromActor, toActor, name, arg]),
           (   get_dict(K, E, V)
           ->  string(V), string_length(V, L), L =< 200
           ;   true
           )),
    (   get_dict(layer, E, Layer) -> Layer == "actor" ; true ).

json_event(E, event(From, To, Kind, Dir, T, What, Extra)) :-
    atom_string(From, E.from),
    atom_string(To, E.to),
    atom_string(Kind, E.kind),
    atom_string(Dir, E.dir),
    get_dict(t, E, T),
    (   get_dict(what, E, What0) -> atom_string(What, What0) ; What = '' ),
    findall(K-V, ( member(K, [layer, fromActor, toActor, name, arg]), get_dict(K, E, V) ), Pairs),
    dict_pairs(Extra, _, Pairs).


                /*******************************
                *         ADMIN ROUTES         *
                *******************************/

%!  admin_request_check(+Request, +HomePort, +Token, -Result) is det.
%
%   Result is ok, or refused(Status, Reason) for a request that is not a
%   POST (405), whose Host is not the home node on a loopback name (403),
%   whose Origin is not the home node's (403), that is not JSON (415), or
%   that lacks the admin token (403).
admin_request_check(Request, HomePort, Token, Result) :-
    (   \+ memberchk(method(post), Request)
    ->  Result = refused(405, method_not_allowed)
    ;   \+ ( memberchk(host(Host), Request),
             memberchk(port(Port), Request),
             Port == HomePort,
             loopback_name(Host) )
    ->  Result = refused(403, bad_host)
    ;   \+ ( memberchk(origin(Origin), Request),
             home_origin(HomePort, Origin) )
    ->  Result = refused(403, bad_origin)
    ;   \+ ( memberchk(content_type(Type), Request),
             sub_atom(Type, 0, _, _, 'application/json') )
    ->  Result = refused(415, not_json)
    ;   \+ ( memberchk(x_local_web_token(Given), Request),
             atom_string(Given, GivenS),
             atom_string(Token, TokenS),
             GivenS == TokenS )
    ->  Result = refused(403, bad_token)
    ;   Result = ok
    ).

loopback_name(Host) :-
    memberchk(Host, [localhost, '127.0.0.1', '::1', '[::1]']).

home_origin(Port, Origin) :-
    atom_string(Origin, S),
    member(Name, ["localhost", "127.0.0.1", "[::1]"]),
    format(string(S), "http://~w:~w", [Name, Port]),
    !.

admin_handler(Request) :-
    (   home(Port, _)
    ->  local_web_admin_token(Token),
        admin_request_check(Request, Port, Token, Check)
    ;   Check = refused(503, not_ready)
    ),
    (   Check = refused(Code, Reason)
    ->  reply_json_dict(_{answer:refused, reason:Reason}, [status(Code)])
    ;   memberchk(content_length(Len), Request), Len > 600000
    ->  reply_json_dict(_{answer:refused, reason:request_too_large}, [status(413)])
    ;   memberchk(path_info(Path), Request),
        atom_concat('/', Action, Path),
        catch(http_read_json_dict(Request, Data), _, fail),
        is_dict(Data)
    ->  catch(admin_action(Action, Data, Reply), E,
              ( print_message(warning, E), Reply = _{answer:refused, reason:internal_error} )),
        reply_json_dict(Reply)
    ;   reply_json_dict(_{answer:refused, reason:bad_request}, [status(400)])
    ).

admin_action(status, _, Reply) :- !,
    status_reply(Reply).
admin_action(description, _, Reply) :- !,
    description_reply(Reply).
admin_action(save, Data, Reply) :- !,
    (   get_dict(text, Data, Text), string(Text)
    ->  save_description(Text, Answer),
        (   Answer = saved(Plan)
        ->  maplist(plan_json, Plan, Pending),
            Reply = _{answer:saved, pending:Pending}
        ;   Answer = refused(Reason, Errors)
        ->  maplist(error_json, Errors, ErrorsJson),
            Reply = _{answer:refused, reason:Reason, errors:ErrorsJson}
        ;   answer_reply(Answer, Reply)
        )
    ;   Reply = _{answer:refused, reason:bad_request}
    ).
admin_action(apply, _, Reply) :- !,
    apply_description(applied(Plan)),
    maplist(plan_json, Plan, Actions),
    Reply = _{answer:applied, actions:Actions}.
admin_action(create, Data, Reply) :- !,
    create_local_node(Data, Answer),
    answer_reply(Answer, Reply).
admin_action(update_db, Data, Reply) :- !,
    (   data_name(Data, Name), get_dict(text, Data, Text)
    ->  update_shared_db(Name, Text, Answer)
    ;   Answer = refused(bad_request)
    ),
    answer_reply(Answer, Reply).
admin_action(log, Data, Reply) :- !,
    (   data_name(Data, Name), ( local_node(Name, _) ; node_state(Name, _, _) )
    ->  log_tail(Name, 32768, Text),
        Reply = _{answer:log, name:Name, log:Text}
    ;   Reply = _{answer:refused, reason:no_such_node}
    ).
admin_action(Action, Data, Reply) :-
    memberchk(Action-Goal, [start-start_local_node, stop-stop_local_node,
                            restart-restart_local_node, remove-remove_local_node]),
    !,
    (   data_name(Data, Name)
    ->  call(Goal, Name, Answer)
    ;   Answer = refused(no_such_node)
    ),
    answer_reply(Answer, Reply).
admin_action(_, _, _{answer:refused, reason:unknown_action}).

data_name(Data, Name) :-
    get_dict(name, Data, Text),
    text_atom(Text, Name).

answer_reply(refused(Reason), _{answer:refused, reason:Reason}) :- !.
answer_reply(starting(Name, Port), _{answer:starting, name:Name, port:Port}) :- !.
answer_reply(Answer, _{answer:Kind, name:Name}) :-
    Answer =.. [Kind, Name].
