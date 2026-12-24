:- module(r2_receiver, [serve/0]).
serve :-
    writeln(ready), flush_output,
    repeat,
    read_line_to_string(user_input, Cmd),
    ( Cmd=="done" -> !
    ; Cmd==end_of_file -> !
    ; aggregate_all(count,node_ws:ws_actor(_,_),Ws),
      aggregate_all(count,actors:pid_thread(_,_),Pids),
      aggregate_all(count,node_lifetime:actor_owner_row(_,_,_,_),Owners),
      format('~d ~d ~d~n',[Ws,Pids,Owners]), flush_output, fail ).
