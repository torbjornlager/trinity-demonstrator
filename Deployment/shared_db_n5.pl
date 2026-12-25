% N5 adds these predicates to the common database.

% Statechart example 10 defines its own local_label/1.
% The chart uses that definition while it runs.
shared_fact(n5_shared_db).
local_label(n5_shared_db).
shared_transition_enabled.
