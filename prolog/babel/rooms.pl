:- module(babel_rooms,[serve/0, blueprint/2]).
:- use_module(library(http/thread_httpd)).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/http_json)).
:- use_module(library(lists)).
:- use_module(library(http/http_parameters)).
:- use_module(library(process)).

:- http_handler(root('babel/api/voice'), voice_request, [prefix, methods([get,head])]).
:- discontiguous s/4, s/6.
:- set_prolog_flag(double_quotes,string).
:- http_handler(root('babel/api/room'), room_request, [prefix, methods([get,head])]).

load_graph :-
    forall(member(File,['wn_s.pl','wn_g.pl','wn_hyp.pl','wn_ins.pl']),
           (directory_file_path('/data',File,Path),
            load_files(Path,[encoding(iso_latin_1)]))).

serve :-
    load_graph,
    http_server(http_dispatch,[port(8080),workers(4)]),
    thread_get_message(stop).

parent(A,B) :- hyp(A,B).
parent(A,B) :- ins(A,B).
:- table depth(_,min).
depth(100001740,0).
depth(Id,D) :- parent(Id,P), depth(P,N), D is N+1.

edge(A,B,up) :- parent(A,B).
edge(A,B,down) :- parent(B,A).
edge(A,B,sense) :- s(A,_,W,n,_,_),s(B,_,W,n,_,_), A =\= B.

blueprint(Id,Room) :-
    s(Id,1,Name,n,_,_), g(Id,Gloss), depth(Id,Depth),
    findall(W,s(Id,_,W,n,_,_),Words),
    findall(exit(R,Label,B),(edge(Id,B,R),s(B,1,Label,n,_,_)),Raw),
    sort(Raw,Unique),
    findall(_{relation:R,target:B,name:Label},member(exit(R,Label,B),Unique),Exits),
    ancestry(Id, Depth, Path),
    Room=_{ancestry:Path,synset_id:Id,name:Name,lemmas:Words,gloss:Gloss,depth:Depth,exits:Exits}.

% Pick one shortest chain even where a concept has several parents.
ancestry(Id, D, [_{id:Id,name:Name}|Rest]) :-
    s(Id,1,Name,n,_,_),
    ( D =:= 0 -> Rest=[]
    ; P is D-1, once((parent(Id,Next),depth(Next,N),N=:=P)), ancestry(Next,P,Rest)
    ).

request_id(Request,Id) :-
    memberchk(path_info(Path),Request), atom_concat('/',Digits,Path),
      atom_length(Digits,9),atom_codes(Digits,Codes),maplist(between(48,57),Codes),
      atom_number(Digits,Id).

room_request(Request) :-
    ( request_id(Request,Id), once(blueprint(Id,Room))
    -> format('Cache-Control: public, max-age=86400~n'),reply_json_dict(Room)
    ; reply_json_dict(_{error:"Unknown noun"},[status(404)]) ).

% Only synthesize the first lemma of an existing noun, never arbitrary request text.
voice(us,'en-us').
voice(uk,'en-gb').
voice(scotland,'en-gb-scotland').
voice(rose,'en-us+f3').
voice(ivy,'en+f4').

voice_request(Request) :-
    http_parameters(Request,[voice(Key,[default(us),oneof([us,uk,scotland,rose,ivy])])]),
    voice(Key,Voice),
    ( request_id(Request,Id), once(s(Id,1,Word,n,_,_))
    -> setup_call_cleanup(tmp_file_stream(binary,File,Out),
           (close(Out), render_word(Word,File,Voice),
            setup_call_cleanup(open(File,read,In,[type(binary)]),
                (format('Content-type: audio/wav~nCache-Control: public, max-age=86400~n~n'),
                 set_stream(current_output,encoding(octet)),
                 copy_stream_data(In,current_output)),
                close(In))),
           delete_file(File))
    ; reply_json_dict(_{error:"Unknown noun"},[status(404)]) ).

render_word(Word,File,Voice) :-
    process_create(path('espeak-ng'),['-v',Voice,'-s','138','-w',File,'--',Word],[]).
