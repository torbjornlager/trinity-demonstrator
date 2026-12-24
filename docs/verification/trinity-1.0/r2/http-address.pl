% Diagnostic only. SWI's default footer calls gethostname/1 on non-200 replies.
:- multifile http:http_address//0.
http:http_address --> [address('SWI-Prolog test node on localhost')].
