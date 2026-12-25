%% Asynchronous remote calls with promise/3-4 and yield/2-3.
%
% Start a remote query with promise/3. Collect its result later
% with yield/2.
%
% @author Asynchronous RPC examples, in Web Prolog.


asynch_test_1(Answer) :-
	promise('https://n3.elfenbenstornet.se', (X=a,sleep(0.5)), Ref, [
        template(X)
    ]),
    yield(Ref, Answer).


asynch_test_2(Answer, Ref) :-
	promise('https://n3.elfenbenstornet.se', (X=a,sleep(0.5)), Ref, [template(X)]),
    yield(Ref, Answer, [
        timeout(0.1)
    ]).
    
    
asynch_test_3(Answer1, Answer2) :-
	promise('https://n3.elfenbenstornet.se', (X=a,sleep(0.5)), Ref1, [
        template(X)
    ]),
	promise('https://n4.elfenbenstornet.se', (Y=b,sleep(0.5)), Ref2, [
        template(Y)
    ]),
    yield(Ref1, Answer1),
    yield(Ref2, Answer2).


asynch_test_4(Answer1, Answer2) :-
	promise('https://n3.elfenbenstornet.se', (p(X),sleep(0.2)), Ref1, [
        template(X),
        offset(1),
        src_text("p(a). p(b).")
    ]),
	promise('https://n4.elfenbenstornet.se', (p(Y),sleep(0.1)), Ref2, [
        template(Y),
        limit(1),
        src_list([p(c), p(d)])
    ]),
    yield(Ref1, Answer1),
    yield(Ref2, Answer2).



/** <examples>

% Start one remote call, then collect its result (Answer =
% success([a], false)).

?- asynch_test_1(Answer).

% A timeout leaves the promise pending. Keep Ref and yield again
% in the same session. Using on_timeout(fail) raises
% timeout_callback_failed(Ref).

?- asynch_test_2(Answer, Ref), yield(Ref, Later).

% Start both remote calls before waiting for either reply.

?- asynch_test_3(Answer1, Answer2).

% As above, but shipping code to each node and slicing the remote
% solution streams with offset/1 and limit/1.

?- asynch_test_4(Answer1, Answer2).

*/

