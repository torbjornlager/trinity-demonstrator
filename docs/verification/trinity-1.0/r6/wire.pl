:- use_module('/opt/trinity/native/prolog/web_prolog/wire_text.pl').
:- initialization(main,main).
main :-
    forall(member(Key-Term,[string-"ab",chars-[a,b],atom-ab,empty-"",codes-[97,98],zero-f(),quoted_empty-'[]']),
      (catch((term_to_wire_text(Term,Text),wire_text_to_term(Text,Out),
              (Term==Out->K=preserved;K=changed),format('~w ~w ~q~n',[Key,K,Out])),
             error(representation_error(Why),_),format('~w rejected ~w~n',[Key,Why])))).
