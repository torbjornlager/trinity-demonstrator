% N4 supplies human/1 facts to the distributed proof.

:- dynamic human/1.

human(plato).
human(aristotle).

% Statechart example 10 defines its own local_label/1.
% The chart uses that definition while it runs.
shared_fact(n4_shared_db).
local_label(n4_shared_db).
shared_transition_enabled.
