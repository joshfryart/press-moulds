require(__dirname + '/core.js'); const C=globalThis.MouldCore;
const t0=Date.now();
const ex={explicit:"y = a sin(b x)",implicit:"x^2 + y^2 = r^2",parametric:"x = a cos(t) + cos(b t), y = a sin(t) - sin(b t)",polar:"r = a + b cos(k theta)",surface:"z = a sin(x) cos(y)",
rup:"z = sqrt((5a*sqrt((y+5)/10)*sqrt((5-y)/10)*(exp(-(4k*(y+5)/10)^2)+0.07c))^2 - (x - 1.5b*((y+5)/10)^2)^2)",
rupo:"x = 2.5a*sin(t)*(exp(-(2k*(1-cos(t)))^2)+0.07c) + 1.5b*((1-cos(t))/2)^2, y = -5*cos(t)", sq:"x^4 + y^4 = r^4", liss:"x = cos(3 t), y = sin(5 t)", pole:"y = tan(x)", hyper:"x*y = 1", cube:"y = x^(1/3)"};
const P={explicit:{a:1,b:1},polar:{a:1,b:1,k:5},parametric:{a:3,b:3},rup:{a:1,b:0.3,k:0.5,c:1},rupo:{a:1,b:.3,k:.5,c:1},implicit:{r:3}};
for (const [k,t] of Object.entries(ex)) {
  const s=C.parse(t); const t1=Date.now();
  const f=C.form(s,P[k]||{},null,Object.assign({},C.DEF_FORM),0.1);
  const md=C.mould(f.hm,{});
  const mesh=C.gridSolid(md.Z,md.nx,md.ny,md.px,md.chamfer,true);
  const vol=C.meshVolume(mesh), bad=C.edgeCheck(mesh);
  const cl=C.clay(f.hm,15,1.35,7);
  console.log(k,s.kind,s.params.join(','),'lines',f.lines.length,'hm',f.hm.nx+'x'+f.hm.ny,'block',md.nx+'x'+md.ny,'tris',mesh.idx.length/3,'vol',(vol/1000).toFixed(2),'vs',(md.vol/1000).toFixed(2),'badEdges',bad,'vents',md.vents,'pockets',md.pockets,'g',cl.grams.toFixed(2),'ms',Date.now()-t1);
}
for (const bad of ["y = sin(", "x = ", "foo(x)", "y = 2 +* x","z = x y", "sin^2 x + y"]) { try{const s=C.parse(bad); console.log('ok',bad,s.kind,s.params)}catch(e){console.log('err',bad,e.message)} }
console.log(C.parse("y = 2x^2").funcs[0](3), C.parse("y = a sin(b x)").funcs[0](Math.PI/2,2,1), C.parse("y=x^(1/3)").funcs[0](-8), C.parse("y = 5a").params);
