% N1 supplies human/1 facts and a grammar.

:- dynamic human/1.

human(plato).
human(aristotle).

% The noun and verb phrases must agree in number.

s(s(NP,VP)) --> np(NP, Num), vp(VP, Num).

np(NP, Num) --> pn(NP, Num).
np(np(Det,N), Num) --> det(Det, Num), n(N, Num).
np(np(Det,N,PP), Num) --> det(Det, Num), n(N, Num), pp(PP).

vp(vp(V,NP), Num) --> v(V, Num), np(NP, _).
vp(vp(V,NP,PP), Num) --> v(V, Num), np(NP, _), pp(PP).

pp(pp(P,NP)) --> p(P), np(NP, _).

det(det(a), sg) --> [a].
det(det(the), _) --> [the].

pn(pn(john), sg) --> [john].

n(n(man), sg) --> [man].
n(n(men), pl) --> [men].
n(n(telescope), sg) --> [telescope].

v(v(sees), sg) --> [sees].
v(v(see), pl) --> [see].
v(v(saw), _) --> [saw].

p(p(with)) --> [with].

% N1 imports the movie data, so the Hub marks it as dependent.
% start_n1.pl defines the n1_overlay search path.
:- use_module(n1_overlay(movie_db),
              [movie/2, director/2, actor/3, actress/3]).

/* Movie exercises adapted from an unidentified online source.

   movie(Title, Year)
   director(Title, Director)
   actor(Title, Actor, Role)
   actress(Title, Actress, Role)

   Write a query for each question.

   1. When was American Beauty released?
   2. Which films came out in 2000?
   3. Which films came out before 2000?
   4. Which films came out after 1990?
   5. Which actors appeared in at least two films?
   6. Who directed a film featuring Scarlett Johansson?
   7. Which actors have also directed a film?
   8. Repeat question 7 using both actor/3 and actress/3.
   9. Which films feature both John Goodman and Jeff Bridges?

   Then define these rules.

   released_after(M, Y)   Film M came out after year Y.
   released_before(M, Y)  Film M came out before year Y.
   same_year(M1, M2)      Both films came out in the same year.
   co_star(A1, A2)        Both performers appear in one film.
*/

/** <examples>

?- movie(american_beauty, Y).
?- movie(M, 2000).
?- movie(M, Y), Y < 2000.
?- movie(M, Y), Y > 1990.
?- actor(M1, A, _), actor(M2, A, _), M1 @> M2.
?- actress(M, scarlett_johansson, _), director(M, D).
?- actor(_, A, _), director(_, A).
?- (actor(_, A, _) ; actress(_, A, _)), director(_, A).
?- actor(M, john_goodman, _), actor(M, jeff_bridges, _).
*/
