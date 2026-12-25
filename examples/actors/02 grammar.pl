%% s(?Tree)//
%
% Parse the sentence with phrase/2. Use Next to see another
% attachment for the telescope.
%
% @param Tree - parse tree of the sentence.
% @author A textbook fragment, in Web Prolog.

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


/** <examples>

% Compare the two readings with Next.
?- phrase(s(Tree), [john,sees,a,man,with,a,telescope]).

% Generate sentences one at a time.
?- phrase(s(_), Sentence).

*/
