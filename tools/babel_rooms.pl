% swipl -q -s tools/babel_rooms.pl -- /path/to/prolog > web/babel/rooms.json
:- use_module(library(http/json)).
:- discontiguous s/4, s/6.
:- initialization(main, main).

room(puppy,    101322604, 'Puppy').
room(dog,      102084071, 'Dog').
room(canine,   102083346, 'Canine').
room(domestic, 101317541, 'Domestic animal').
room(corgi,    102112826, 'Corgi').
room(iron,     102710044, 'Andiron').
room(frank,    107676602, 'Hot dog').

:- table depth(_, min).
depth(100001740, 0).
depth(Id, Depth) :- hyp(Id, Parent), depth(Parent, D), Depth is D + 1.

% The playable subgraph includes only exits whose destinations we can display.
exit_to(A, B, up)   :- hyp(A, B).
exit_to(A, B, down) :- hyp(B, A).
exit_to(A, B, lift) :- s(A, _, dog, n, _, _), s(B, _, dog, n, _, _).

blueprint(Key, Room) :-
    room(Key, Id, Title),
    downcase_atom(Title, Lemma),
    once(s(Id, _, Lemma, n, _, _)),
    g(Id, Gloss),
    depth(Id, Depth),
    findall(Word, s(Id, _, Word, n, _, _), Lemmas),
    findall(_{target:Dest, relation:Relation},
            (room(Dest, Other, _), Id =\= Other, exit_to(Id, Other, Relation)), Exits),
    Exits = [_|_],
    Room = _{name:Title, synset_id:Id, gloss:Gloss, depth:Depth, lemmas:Lemmas, exits:Exits}.

main([Directory]) :-
    forall(member(File, ['wn_s.pl','wn_hyp.pl','wn_g.pl']),
           (directory_file_path(Directory, File, Path), load_files(Path, [encoding(iso_latin_1)]))),
    findall(Key-Data, blueprint(Key, Data), Pairs),
    length(Pairs, 7),
    dict_pairs(Rooms, _, Pairs),
    json_write_dict(current_output, Rooms, [width(100)]), nl.
