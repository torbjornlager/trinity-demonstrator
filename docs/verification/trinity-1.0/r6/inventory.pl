:- use_module(library(http/json)).
:- initialization(main,main).
row(K,N,A,V) :-
    json_write_dict(current_output,_{kind:K,name:N,arity:A,value:V},[width(0)]),nl.
item(index(Head,Module,_),Kind) :-
    compound(Head), !, compound_name_arity(Head,N,A),row(Kind,N,A,Module).
item(index(N,A,Module,_),Kind) :- !,row(Kind,N,A,Module).
item(index(N,Module,_),Kind) :- !, row(Kind,N,0,Module).
item(builtin_goal_policy(G,F,P),_) :- !,functor(G,N,A),row(family,N,A,F),row(profile,N,A,P).
item(goal_required_profile(G,P),_) :- !,functor(G,N,A),row(profile,N,A,P).
item(blacklisted_goal_pattern(G,F),_) :- !,functor(G,N,A),row(pattern,N,A,F).
item((:-module(standard_library,Exports)),_) :- !,forall(member(N/A,Exports),row(wrapper,N,A,standard_library)).
item(_, _).
scan(Kind,Path) :-
    setup_call_cleanup(open(Path,read,In),
      (repeat,read_term(In,T,[syntax_errors(error)]),
       (T==end_of_file-> ! ; item(T,Kind),fail)),close(In)).
main :-
    forall((current_predicate(system:N/A),\+sub_atom(N,0,1,_,'$'),
            functor(G,N,A),predicate_property(system:G,built_in)),
           ( (predicate_property(system:G,iso)->K=iso;K=system),row(native,N,A,K))),
    forall(current_arithmetic_function(T),(functor(T,N,A),row(arithmetic,N,A,expression))),
    forall(absolute_file_name(library('INDEX.pl'),F,[access(read),solutions(all)]),scan(native,F)),
    forall(member(File,[node_builtin_policy,node_profile_policy,node_sandbox,standard_library]),
      (atomic_list_concat(['/opt/trinity/native/prolog/web_prolog/',File,'.pl'],P),scan(policy,P))),
    (repeat,read_line_to_string(user_input,X),(X==end_of_file-> ! ; scan(browser,X),fail)).
