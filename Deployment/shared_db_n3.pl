% N3 asks N4 for additional human/1 facts.

:- dynamic mortal/1, human/1.

mortal(X) :- human(X).

human(socrates).
human(X) :- rpc('https://n4.elfenbenstornet.se', human(X)).

% Statechart example 10 defines its own local_label/1.
% The chart uses that definition while it runs.
shared_fact(n3_shared_db).
local_label(n3_shared_db).
shared_transition_enabled.

% These operations use the node's configured model service.
model_answer(Prompt, Result) :-
    model_service:model_answer(Prompt, Result).

% The caller keeps the conversation history.
model_chat(Messages, Result) :-
    model_service:model_chat(Messages, Result).

% Jev requires WP_JEV_SERVICE=yes and TYPESAFE_API_KEY.
jev_deployment_observation(Text, Result) :-
    jev_service:jev_deployment_observation(Text, Result).
