%% Linda: programs belonging to different users share a
%% blackboard.
%
% On n3, n4 or n5, write a message to the shared blackboard.
% Compare reading it with taking it.

/** <examples>

% Producer (Alice): put something on the blackboard, then leave
% if you like.
?- linda_out(message(blue, hello)).

% Consumer (Bob, another session): take Alice's message. May be
% run first.
?- linda_in(message(blue, Message)).

% Synchronization: Bob waits here until Alice publishes the ready
% signal.
?- linda_in(ready(blue)).

% Alice releases Bob by publishing the signal in her own session.
?- linda_out(ready(blue)).

% Shared data: Alice publishes a setting.
?- linda_out(setting(blue, colour, green)).

% Any client can read it; reading leaves the tuple available to
% other clients.
?- linda_rd(setting(blue, colour, Colour)).

% A nonblocking read lets the program handle missing data
% immediately.
?- ( linda_rdp(setting(blue, size, Size))
   -> write(Size), nl
   ;  write('No size has been published'), nl ).

% Clean up the shared setting by taking it.
?- linda_inp(setting(blue, colour, green)).

*/
