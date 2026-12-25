%% Reasoning about service requests, before adding an agent.
%
% Classify a service request locally. Change the cost and compare
% the decisions.

% Policy

complete(Fields) :-
    memberchk(service(_), Fields),
    memberchk(cost(_), Fields).

permit(Fields) :-
    memberchk(service(Service), Fields),
    memberchk(Service, [laptop, vpn]),
    memberchk(cost(Cost), Fields),
    Cost =< 1000.

forbid(Fields) :-
    memberchk(service(restricted), Fields).
forbid(Fields) :-
    memberchk(service(vpn), Fields).

% Assessment: the order matters. Check completeness first, then
% conflict, prohibition, permission, and gap.

classify(Fields, insufficient(missing_fields)) :-
    \+ complete(Fields), !.
classify(Fields, conflicting) :-
    permit(Fields), forbid(Fields), !.
classify(Fields, forbidden) :-
    forbid(Fields), !.
classify(Fields, permitted) :-
    permit(Fields), !.
classify(_, insufficient(policy_gap)).

/** <examples>

% A laptop within budget is permitted.

?- classify([service(laptop), cost(700)], Decision).

% Restricted services are forbidden.

?- classify([service(restricted), cost(1)], Decision).

% Both rules apply to a low-cost VPN: report the conflict
% explicitly.

?- classify([service(vpn), cost(10)], Decision).

% A missing cost is an information deficit.

?- classify([service(laptop)], Decision).

% Training has complete fields, but neither policy rule covers
% it.

?- classify([service(training), cost(500)], Decision).

% Crossing the budget removes permission. It does not establish
% prohibition.

?- classify([service(laptop), cost(1001)], Decision).

*/
