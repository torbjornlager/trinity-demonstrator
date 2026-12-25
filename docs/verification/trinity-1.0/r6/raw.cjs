const path=require('node:path');
require(path.resolve(process.argv[2]))({arguments:['-q']}).then(e=>{
 const q=String.raw`findall([N,A],(current_predicate(system:N/A),\+sub_atom(N,0,1,_,'$'),functor(H,N,A),predicate_property(system:H,built_in)),Pairs),findall([F,K],(current_arithmetic_function(T),functor(T,F,K)),Maths)`;
 const {Pairs,Maths}=e.prolog.query(q).once();
 if(!Array.isArray(Pairs)||!Array.isArray(Maths))throw Error('Missing engine inventory');
 console.log(JSON.stringify({Pairs,Maths}));
});
