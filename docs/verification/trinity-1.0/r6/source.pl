r6_text("ab").
r6_word --> "ab".
r6_value(X):- X is 1+2.
r6_identity(X,X).
r6_eq5(X,X,X,X,X).
r6_parse(T):-term_string(T,'"ab"').
r6_dot(V):-D=p{x:42},V=D.x.
r6_if(X,Y):- (X==foo *-> Y=ok; Y=no).
