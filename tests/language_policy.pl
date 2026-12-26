% Offline managed policy checks. Load after the native node and launcher.
% See docs/SECURITY-CONTRACT.md for the isolated invocation.
check_language_policy :-
    setenv('WP_LANGUAGES',both),
    check_profiles(blacklist,10,10000),
    setenv('WP_SANDBOX',whitelist),
    setenv('WP_TIMEOUT',4),
    setenv('WP_MAX_INFLIGHT',2),
    setenv('WP_MAX_CALL_INFERENCES',500000),
    setenv('WP_MAX_ACTOR_STACK_BYTES',67108864),
    setenv('WP_MAX_ACTORS',32),
    check_profiles(whitelist,4,32).

check_profiles(Sandbox,Timeout,Max) :-
    forall(member(Profile,[isobase,isotope,actor]),
           check_profile_policy(Profile,Sandbox,Timeout,Max)).

check_profile_policy(Profile,Sandbox,Timeout,Max) :-
    setenv('WP_PROFILE',Profile),
    resolve_config([_,_,options-Options]),
    memberchk(auth(private),Options),
    memberchk(languages(both),Options),
    memberchk(sandbox(Sandbox),Options),
    memberchk(timeout(Timeout),Options),
    memberchk(max_actors(Max),Options),
    memberchk(profile(Profile),Options),
    findall(K-V,(member(Opt,Options),Opt=..[K,V]),Pairs),
    node_principal_policy:normalize_principal_policies(
        [_{id:"reader",capabilities:[public_read]},
         _{id:"author",capabilities:[execute]}],Policies),
    dict_create(Fixture,node_runtime,[principal_policies-Policies|Pairs]),
    node_runtime_state:register_node_runtime(3060,Fixture),
    node_runtime_state:with_node_port_context(3060,
        user:compare_policy(Profile)).

compare_policy(Profile) :-
    policy_snapshot(portable,chars,A),
    policy_snapshot(swi,string,B),
    A == B,
    text_config:text_double_quotes(chars),
    format('~w ~q~n',[Profile,A]).

policy_snapshot(Language,Quotes,Snapshot) :-
    text_config:request_language([search([language=Language])],Language),
    text_config:with_language(Language,user:read_policy(Quotes,Snapshot)).

read_policy(Quotes,policy(Access,Limits)) :-
    text_config:text_double_quotes(Quotes),
    maplist(access_row,[anonymous,"unknown","reader","author"],Access),
    Access = [row([public_read],no),row([],no),row([public_read],no),row([public_read,execute],yes)],
    maplist(policy_value,[auth,profile,sandbox,timeout,max_inflight_calls,
        rate_window_seconds,max_call_requests_per_window,
        max_session_spawns_per_window,max_term_text_bytes,max_load_text_bytes,
        max_actor_stack_bytes,max_call_inferences,max_actors,
        max_interaction_log_bytes,max_interaction_log_backups],Limits),
    memberchk(max_actor_stack_bytes-Stack,Limits),
    actors:hook_thread_options([stack_limit(Stack)]),
    memberchk(max_call_inferences-Inferences,Limits),
    toplevel_actors:hook_inference_limit(Inferences),
    memberchk(max_actors-Max,Limits),
    Below is Max-1,
    \+ actors:hook_admit_spawn(Below,[]),
    catch(actors:hook_admit_spawn(Max,[]),
          error(resource_error(actors),_),Result=limited),
    Result == limited.

policy_value(Key,Key-Value) :-
    node_runtime_state:current_node_value(Key,Value).

access_row(Id,row(Caps,Execute)) :-
    node_auth:principal_from_id(Id,P),
    findall(C,(node_capabilities:valid_capability(C),
               node_auth:principal_has_capability(P,C)),Caps),
    (node_auth:principal_execution_authorized(P) -> Execute=yes ; Execute=no).
