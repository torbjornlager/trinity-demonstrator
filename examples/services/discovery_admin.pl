:- module(discovery_admin, [attach/2]).

/** <module> N0 register controls and development-site catalog

Loaded only by an opted-in discovery hub. The public route is read-only.
The catalog has a single writer per state file, independent of probe sweeps.
*/
:- use_module(discovery_hub, [register_admin/2]).
:- use_module(library(web_prolog/node_auth), [request_principal/2, principal_has_capability/2, principal_id/2]).
:- use_module(library(web_prolog/node_input_limits), [current_max_admin_json_bytes/1]).
:- use_module(library(web_prolog/node_runtime_state), [with_node_request_context/2,current_node_port/1]).
:- use_module(library(web_prolog/node_log), [log_event/1]).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/http_json)).
:- use_module(library(http/json)).
:- use_module(library(uri)).
:- use_module(library(uuid)).
:- use_module(library(lists)).
:- use_module(library(apply)).

:- dynamic catalog/3.  % Port, absolute state file, validated document
:- http_handler(root('discovery/sites'), handle(public), [methods([get])]).
:- http_handler(root('admin/sites'), handle(sites), [methods([get,post])]).
:- http_handler(root('admin/register'), handle(register), [methods([get,post])]).

attach(Port, File) :-
    absolute_file_name(File, Path, [access(none)]),
    ( exists_file(Path) -> load_catalog(Path, Doc)
    ; module_property(discovery_admin,file(Source)),
      file_directory_name(Source, Dir),
      directory_file_path(Dir,'development-sites.json',Seed),
      load_catalog(Seed,Doc), store(Path,Doc)
    ),
    transaction((retractall(catalog(_,_,_)), assertz(catalog(Port,Path,Doc)))).

load_catalog(Path, Doc) :-
    setup_call_cleanup(open(Path, read, In, [encoding(utf8)]),
                       json_read_dict(In,Doc), close(In)),
    ( valid_catalog(Doc) -> true ; throw(error(domain_error(site_catalog,Path),_)) ).

% Write beside the target so a failed write cannot truncate the live file.
store(Path, Doc) :-
    atom_concat(Path,'.tmp',Tmp),
    setup_call_cleanup(true,
        ( setup_call_cleanup(open(Tmp,write,Out,[encoding(utf8)]),
                             json_write_dict(Out,Doc,[width(0)]), close(Out)),
          rename_file(Tmp,Path) ),
        (exists_file(Tmp) -> delete_file(Tmp) ; true)).

keys(Dict, Keys) :- is_dict(Dict), dict_keys(Dict, Keys).
valid_catalog(Doc) :-
    keys(Doc,[revision,sites]), integer(Doc.revision), Doc.revision > 0,
    is_list(Doc.sites), length(Doc.sites,Count), Count =< 500,
    maplist(valid_record,Doc.sites,Ids),
    sort(Ids,Unique), length(Unique,Count).

valid_record(Row, Id) :-
    del_dict(id,Row,Id,Fields), text(Id,64),
    string_codes(Id,Codes), maplist(id_char,Codes), valid_fields(Fields).
id_char(C) :- code_type(C,alnum) ; C =:= 0'- .
text(S,Max) :-
    string(S), string_length(S,N), N =< Max, normalize_space(string(T),S), T \== "".
valid_fields(S) :-
    keys(S,[kind,lat,lng,name,note,place,url]),
    memberchk(S.kind,["dev","lp"]), text(S.name,120), text(S.place,180),
    string(S.note), string_length(S.note,Len), Len =< 1000,
    number(S.lat), between_coord(S.lat,90), number(S.lng), between_coord(S.lng,180),
    text(S.url,1024), string_codes(S.url,Codes), \+ (member(C,Codes), C =< 32),
    \+ sub_string(S.url,_,_,_,"\\"),
    uri_components(S.url,uri_components(Scheme,Authority,_,_,_)),
    nonvar(Scheme), memberchk(Scheme,[http,https]), nonvar(Authority),
    uri_authority_components(Authority,uri_authority(User,Pass,Host,Port)),
    var(User), var(Pass), atom(Host), Host \== '',
    ( var(Port) -> true ; integer(Port), between(1,65535,Port) ).
between_coord(X,Limit) :- X >= -Limit, X =< Limit.

handle(Area, Request) :-
    with_node_request_context(Request, dispatch(Area,Request)).

dispatch(Area,Request) :-
    current_node_port(Port),
    ( \+ catalog(Port,_,_) -> reply_json_dict(_{error:unavailable},[status(404)])
    ; Area == 'public' -> public_sites(Port,Request)
    ; request_principal(Request,Principal), principal_has_capability(Principal,admin)
    -> format('Cache-Control: no-store~n'),
       catch(admin(Port,Area,Request,Principal,Result,Code), E,
             (print_message(error,E), Result=_{error:unavailable}, Code=503)),
       reply_json_dict(Result,[status(Code)])
    ; reply_json_dict(_{error:forbidden},[status(403)]) ).

public_sites(Port,Request) :-
    catalog(Port,_,Doc),
    format(atom(Tag),'"sites-~d"',[Doc.revision]),
    format('Cache-Control: no-cache~nETag: ~w~n',[Tag]),
    ( memberchk(if_none_match(Tag),Request) -> format('Status: 304~n~n')
    ; reply_json_dict(Doc) ).

admin(Port,Area,Request,Principal,Result,Code) :-
    ( memberchk(method(get),Request)
    -> ( Area == sites -> catalog(Port,_,Result), Code=200
       ; register_admin(rows,Reply), register_result(Reply,Result,Code) )
    ; current_max_admin_json_bytes(Limit),
      ( \+ (memberchk(content_length(L),Request), L =< 16384, (Limit =:= 0 ; L =< Limit))
      -> Code=413, Result=_{error:too_large}
      ; catch(http_read_json_dict(Request,Data),_,fail), is_dict(Data),
        write_action(Area,Port,Data,Answer,Status)
      -> Result=Answer, Code=Status,
         ( Code == 200 -> audit(Principal,Area,Data.action) ; true )
      ; Code=400, Result=_{error:invalid} ) ).

audit(Principal,Area,Action) :-
    principal_id(Principal,Id),
    format(string(Label),'~w_~w',[Area,Action]),
    ignore(catch(log_event(_{event_type:admin,transport:http,action:Label,
                             status:success,principal:Id}),_,fail)).

write_action(register,_,Data,Result,Code) :-
    keys(Data,[action,id,registration]),
    member(Action,[probe,deregister]), atom_string(Action,Data.action),
    text(Data.id,512), text(Data.registration,64),
    atom_string(Id,Data.id), atom_string(Key,Data.registration),
    register_admin(action(Action,Id,Key),Reply),
    register_result(Reply,Result,Code).
write_action(sites,Port,Data,Result,Code) :-
    get_dict(revision,Data,R), integer(R),
    with_mutex(development_sites, update_sites(Port,Data,Result,Code)).

register_result(rows(Rows),_{rows:Rows},200).
register_result(probing(_),_{result:queued},200).
register_result(removed(_),_{result:removed},200).
register_result(stale,_{error:stale},409).
register_result(not_registered,_{error:curated},409).
register_result(refused(_),_{error:unconfirmed},503).

update_sites(Port,Data,Result,Code) :-
    catalog(Port,Path,Old),
    ( Data.revision \== Old.revision -> Code=409, Result=_{error:conflict}
    ; change(Data,Old.sites,Rows),
      Next is Old.revision+1, New=Old.put(_{revision:Next,sites:Rows}),
      valid_catalog(New),
      sig_atomic((store(Path,New),
                  transaction((retractall(catalog(Port,_,_)),assertz(catalog(Port,Path,New)))))),
      Result=New, Code=200 ).

change(D,Rows,New) :-
    keys(D,[action,revision,site]), D.action == "add", valid_fields(D.site),
    uuid(Key), atom_string(Key,Id), append(Rows,[D.site.put(id,Id)],New).
change(D,Rows,New) :-
    keys(D,[action,id,revision,site]), D.action == "edit", valid_fields(D.site),
    select(Old,Rows,Updated,New), Old.id == D.id, !, Updated=D.site.put(id,D.id).
change(D,Rows,New) :-
    keys(D,[action,id,revision]), D.action == "delete",
    select(Old,Rows,New), Old.id == D.id, !.
