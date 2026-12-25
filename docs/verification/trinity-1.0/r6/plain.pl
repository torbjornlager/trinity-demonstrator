:- use_module(library(http/json)).
:- initialization(main,main).
main :-
    ( current_prolog_flag(argv,[chars]) -> set_prolog_flag(user:double_quotes,chars) ; true ),
    consult('/tmp/fixture.pl'),json_read_dict(current_input,P),
    forall(member(C,P.cases),
      (catch((term_string(Parsed,C.goal),
              (current_prolog_flag(argv,[expanded]) -> expand_goal(Parsed,G) ; G=Parsed),
              (call(G)->R=success;R=failure)),error(E,_),functor(E,R,_)),
       json_write_dict(current_output,_{id:C.id,result:R},[width(0)]),nl)).
