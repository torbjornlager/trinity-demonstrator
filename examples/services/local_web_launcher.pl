:- module(local_web_launcher, [
    local_web_folder/1,           % -Dir
    local_web_admin_token/1,      % -Token
    create_local_node/2,          % +Request, -Answer
    start_local_node/2,           % +Name, -Answer
    stop_local_node/2,            % +Name, -Answer
    restart_local_node/2,         % +Name, -Answer
    remove_local_node/2,          % +Name, -Answer
    local_node/2,                 % ?Name, ?Options
    local_node_status/2,          % ?Name, -Dict
    admin_request_check/4,        % +Request, +HomePort, +Token, -Result
    launch_environment/3          % +Name, +Options, -Environment
]).

/** <module> The launcher of a local Prolog Web

The home node of a local Prolog Web (docs/LOCAL_WEB_PLAN.md §3, slice 2)
starts and stops other nodes on this machine. Each node is a separate
`swipl` process running Deployment/start_node.pl, as a node on another
machine would be. The launcher:

  - records each node as a `local_node(Name, Options)` fact, the
    description of slice 3 (plan §4);
  - starts the process with the node's settings from a fixed list of
    `WP_*` names (launch_environment/3), blanking every other setting
    start_node.pl reads, so that nothing of the home node's own
    configuration reaches it;
  - once the node answers /healthz, nominates it to the local hub under
    its name. The hub probes it and lists it as it would any node that
    opts in (plan §3.2): the node lists the hub in `discovery_hubs`;
  - watches the process, and when it exits tells the hub at once
    (discovery_hub:node_exited/1), a launcher-observed status (§3.4);
  - keeps each node's output in `<folder>/nodes/<name>/node.log`.

It is reached only through `POST /local-web/admin/<action>` (plan §8),
never through /call. Every admin request must name the home node in its
Host header (localhost or a loopback address, with the home port), come
from the home node's own Origin, carry JSON, and carry the admin token
in an `X-Local-Web-Token` header. The token is generated on the first
start, kept in `<folder>/admin-token`, and printed in the console with
a link that carries it. The actions:

    status                       the nodes, the next free name and port
    create {name, port, profile, description, shared_db}
                                 describe a node and start it
    start {name}                 start a described node again
    stop {name}, restart {name}, remove {name}
    log {name}                   the end of the node's log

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

:- dynamic
    local_node/2,                 % Name, Options (in the order they were made)
    node_process/2,               % Name, Pid
    node_state/3,                 % Name, State, Detail
    node_hub_id/2,                % Name, Id in the hub's register
    stopping/1,                   % Name: a stop was asked for
    home/2,                       % Port, Url of the home node
    admin_token_cache/1,
    launcher_dir/1.

:- prolog_load_context(directory, Dir), asserta(launcher_dir(Dir)).

:- http_handler(root('local-web'/admin), admin_handler, [prefix, id(local_web_admin)]).

:- multifile user:node_started_hook/1.
user:node_started_hook(Port) :-
    local_web_launcher:home_started(Port).

:- at_halt(local_web_launcher:stop_all).

profiles([isobase, isotope, actor]).


                /*******************************
                *        THE HOME NODE         *
                *******************************/

%!  home_started(+Port) is det.
%
%   Called once the home node listens: remember its address, make sure
%   the folder and the admin token exist, and print the links.
home_started(Port) :-
    home_url(Port, Url),
    retractall(home(_, _)),
    assertz(home(Port, Url)),
    local_web_folder(Dir),
    local_web_admin_token(Token),
    format("~nLocal Prolog Web~n"),
    format("  Studio:  ~w/studio~n", [Url]),
    format("  Network: ~w/discovery-hub~n", [Url]),
    format("  Admin:   ~w/discovery-hub?token=~w~n", [Url, Token]),
    format("  (the admin link starts and stops nodes on this machine: keep it to yourself)~n"),
    format("  Folder:  ~w~n", [Dir]),
    flush_output.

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
                *       DESCRIBING A NODE      *
                *******************************/

%!  create_local_node(+Request, -Answer) is det.
%
%   Request is a dict with the optional keys name, port, profile,
%   description and shared_db. Answer is starting(Name, Port) or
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
        request_shared_db(Request, SharedDb, R5),
        (   member(R, [R1, R2, R3, R4, R5]), R \== ok
        ->  Answer = R
        ;   assertz(local_node(Name, [port(Port), profile(Profile),
                                      description(Description), shared_db(SharedDb)])),
            set_state(Name, stopped, ''),
            Answer = starting(Name, Port)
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
            discovery_hub:node_name(Name),
            \+ discovery_hub:reserved_id(Name)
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
    local_node(_, Options),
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
    ->  (   text_atom(Text, Profile0),
            downcase_atom(Profile0, Profile),
            profiles(Profiles),
            memberchk(Profile, Profiles)
        ->  Result = ok
        ;   Result = refused(bad_profile)
        )
    ;   Profile = actor,
        Result = ok
    ).

request_description(Request, Description, Result) :-
    (   request_value(Request, description, Text)
    ->  (   ( string(Text) ; atom(Text) ),
            atom_string(Description, Text),
            atom_length(Description, Len), Len =< 160,
            atom_codes(Description, Codes),
            \+ ( member(C, Codes), C < 32 )
        ->  Result = ok
        ;   Result = refused(bad_description)
        )
    ;   Description = '',
        Result = ok
    ).

%   A Prolog file on this machine; a relative path is in the folder.
request_shared_db(Request, File, Result) :-
    (   request_value(Request, shared_db, Text)
    ->  (   ( string(Text) ; atom(Text) ),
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
        )
    ;   File = '',
        Result = ok
    ).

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
    Own = [ 'WP_PORT'=Port,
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
            'WP_LOCAL_NODE_NAME'=Name
          ],
    start_node_settings(Names),
    findall(N='', ( member(N, Names), \+ memberchk(N=_, Own) ), Blank),
    append(Own, Blank, Environment).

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
watch(Name, Pid) :-
    catch(process_wait(Pid, Status), _, Status = unknown),
    with_mutex(local_web_launcher,
               ( retractall(node_process(Name, Pid)),
                 (   retract(stopping(Name))
                 ->  State = stopped, Detail = ''
                 ;   State = exited, exit_text(Status, Detail)
                 ),
                 (   local_node(Name, _)
                 ->  set_state(Name, State, Detail)
                 ;   retractall(node_state(Name, _, _))
                 )
               )),
    catch(( node_log(Name, LogFile),
            setup_call_cleanup(open(LogFile, append, Log),
                               format(Log, "--- ~w: ~w ---~n", [Name, Status]),
                               close(Log)) ),
          _, true),
    (   node_hub_id(Name, Id)
    ->  catch(discovery_hub:node_exited(Id), _, true)
    ;   true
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
start_local_node(Name, Answer) :-
    launch(Name, Answer0),
    ( Answer0 == ok -> Answer = starting(Name) ; Answer = Answer0 ).

%!  stop_local_node(+Name, -Answer) is det.
%
%   Ask the node's process to drain and exit (SIGTERM), and kill it if it
%   is still there ten seconds later.
stop_local_node(Name, Answer) :-
    with_mutex(local_web_launcher, stop_(Name, Answer)).

stop_(Name, Answer) :-
    (   \+ local_node(Name, _)
    ->  Answer = refused(no_such_node)
    ;   node_process(Name, Pid)
    ->  ( stopping(Name) -> true ; assertz(stopping(Name)) ),
        set_state(Name, stopping, ''),
        catch(process_kill(Pid, term), _, true),
        thread_create(kill_if_still_there(Name, Pid, 10), _, [detached(true)]),
        Answer = stopping(Name)
    ;   Answer = refused(not_running)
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
%   Stop the node if it runs, then start it again with its options. The
%   restart runs in its own thread; Answer is restarting(Name) or
%   refused(Reason).
restart_local_node(Name, Answer) :-
    (   \+ local_node(Name, _)
    ->  Answer = refused(no_such_node)
    ;   thread_create(restart_(Name), _, [detached(true)]),
        Answer = restarting(Name)
    ).

restart_(Name) :-
    stop_local_node(Name, _),
    (   wait_for_any_exit(Name, 15)
    ->  launch(Name, _)
    ;   true
    ).

%!  remove_local_node(+Name, -Answer) is det.
%
%   Stop the node, forget it, and take it out of the hub's register. Its
%   folder and log stay.
remove_local_node(Name, Answer) :-
    (   \+ local_node(Name, _)
    ->  Answer = refused(no_such_node)
    ;   stop_local_node(Name, _),
        wait_for_any_exit(Name, 15),
        with_mutex(local_web_launcher,
                   ( retractall(local_node(Name, _)),
                     retractall(node_state(Name, _, _)),
                     (   retract(node_hub_id(Name, Id))
                     ->  true
                     ;   Id = none
                     ) )),
        ( Id == none -> true ; catch(discovery_hub:deregister_node(Id), _, true) ),
        Answer = removed(Name)
    ).

stop_all :-
    forall(node_process(_, Pid), catch(process_kill(Pid, term), _, true)).


                /*******************************
                *            STATUS            *
                *******************************/

%!  local_node_status(?Name, -Dict) is nondet.
local_node_status(Name, Status) :-
    local_node(Name, Options),
    option_value(port, Options, Port),
    option_value(profile, Options, Profile),
    option_value(description, Options, Description),
    option_value(shared_db, Options, SharedDb),
    format(atom(Url), 'http://localhost:~w', [Port]),
    ( node_state(Name, State, Detail) -> true ; State = stopped, Detail = '' ),
    ( node_process(Name, Pid) -> PidValue = Pid ; PidValue = null ),
    ( node_hub_id(Name, Id) -> IdValue = Id ; IdValue = null ),
    Status = _{name:Name, port:Port, url:Url, profile:Profile, description:Description,
               shared_db:SharedDb, state:State, detail:Detail, pid:PidValue, hub_id:IdValue}.

status_reply(Reply) :-
    findall(S, local_node_status(_, S), Nodes),
    port_range(Lo, Hi),
    next_name(Name),
    ( next_port(Port) -> true ; Port = null ),
    local_web_folder(Dir),
    profiles(Profiles),
    Reply = _{nodes:Nodes, ports:[Lo, Hi], next:_{name:Name, port:Port},
              profiles:Profiles, folder:Dir}.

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
                *   THE REGISTER FOR THE NODES  *
                *******************************/

%   The Studio a launched node serves lists the local hub's nodes, which
%   it reads from the hub's /call: a request from another origin. In
%   production the edge proxy allows that for n0 (Deployment/Caddyfile);
%   on this machine there is no proxy, so the home node allows its
%   register's GET /call to the pages of the nodes on this machine, and to
%   no other page. The header is written before the handler's own, as
%   library(http/http_cors) does.
:- http_request_expansion(local_web_cors, 50).

local_web_cors(Request, Request, _Options) :-
    memberchk(method(get), Request),
    memberchk(path('/call'), Request),
    memberchk(origin(Origin), Request),
    loopback_origin(Origin),
    !,
    format("Access-Control-Allow-Origin: ~w~n", [Origin]),
    format("Vary: Origin~n").
local_web_cors(Request, Request, _Options).

loopback_origin(Origin) :-
    atom_string(Origin, S),
    member(Prefix, ["http://localhost:", "http://127.0.0.1:", "http://[::1]:"]),
    string_concat(Prefix, PortS, S),
    number_string(Port, PortS),
    integer(Port),
    !.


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
    ;   memberchk(content_length(Len), Request), Len > 16384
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
admin_action(create, Data, Reply) :- !,
    create_local_node(Data, Answer),
    answer_reply(Answer, Reply).
admin_action(log, Data, Reply) :- !,
    (   data_name(Data, Name), local_node(Name, _)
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
