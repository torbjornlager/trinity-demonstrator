% N5 publishes Linda as a local Trealla service.

service(linda, meta(actor, protocol(linda_v1))).

% Trealla resolves a bare published service name locally.
linda_local_address(linda).
