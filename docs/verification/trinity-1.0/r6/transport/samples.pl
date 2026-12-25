:- module(samples,[sample/2]).
sample(mixed,          text("ab",[a,b],ab,[97,98])).
sample(empty,          values("",[],'')).
sample(nested,         [one("abc"),two([a,b,c]),["x",[x]]]).
sample(unicode,        pair("λ🐾é",['λ','🐾',é])).
sample(escapes,        pair("a\"b\\c\nd\t",['"', '\\', '\n'])).
sample(whitespace,     [" ",[' '],"\n",['\n']]).
sample(looks_like_code, data("member(X,[a,b]).","[a,b]","\"ab\"")).
sample(shared,         pair(row(X,"ab",Y),row(Y,[a,b],X))).
sample(literal_var,    pair('$VAR'(0),"_1")).
sample(dictionary,     rec{text:"dog",chars:[d,o,g],atom:dog}).
sample(source_data,    src_text('word("dog").')).
sample(plain,          values([a,b],ab,[97,98],[],42)).
sample(end_atom,       end_of_file).
sample(goal_template,  query(thing(X,"ab",[a,b]),result(X,"",[a]))).
sample(success_rows,   success(42,[bindings{'Text':"ab",'Chars':[a,b]}],false)).
sample(error_value,    error(type_error(string,[a,b]),context(test/1,"text"))).
sample(source_string,  src_text("word(\"dog\").")).
