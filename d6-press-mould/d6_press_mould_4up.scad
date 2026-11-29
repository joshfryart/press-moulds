// 4-cavity (2x2) press mould for small pipped d6 (MTG counters).
// Each cavity is corner-up (~35 deg draft on all faces) with its own local
// zigzag parting around it; a short steep ramp brings the parting to a flat
// plane between cavities. Flat flash gutters + vents sit on that plane.
// 3 corner pins (4th corner empty) = halves fit one way only.
// PART = "top" | "bottom" | "both"

/* [Die] */
die     = 10;     // finished die edge, mm (10 / 12 / 16)
edge_r  = 0.6;    // die edge rounding (GUESS)
shrink  = 0.0;    // material shrink %, polymer clay ~0
pip_ang = 30;     // pip cone wall angle vs face; <=30 = no undercut

/* [Mould] */
wall     = 3.0;   // material behind deepest cavity corner (GUESS)
land     = 0.8;   // cut-off land around each cavity
ramp_ang = 60;    // slope of local parting ramp down to flat plane
gutter_w = 1.6;   // flash gutter width
gutter_d = 0.6;   // gutter depth per half
vent_w   = 1.2;   // vent slot width
cav_gap  = 1.5;   // flat between neighbouring gutters
edge_m   = 2.5;   // flat between outer gutters and block edge
bore_d   = 1.5;   // relief bore at each deepest corner
pin_r    = 2.0;   // corner pin radius
pin_h    = 3.0;   // pin height above flat parting plane
clear    = 0.15;  // pin/socket clearance per side
PART     = "both";
$fn = 40;

s   = die*(1+shrink/100);
pip_r  = s*0.085;
pip_sp = s*0.28;
zv  = s*sqrt(3)/2;
ze  = s/(2*sqrt(3));
re  = s*sqrt(2/3);
r1  = re + land;                    // end of local zigzag land
r2  = r1 + ze/tan(ramp_ang);        // ramp meets flat plane (hex circumradius)
rg  = r2 + gutter_w;                // gutter outer
sp  = 2*rg + cav_gap;               // cavity pitch
W   = sp + 2*(rg + edge_m);         // block width
H   = zv + wall;
CEN = [for (i=[-1,1], j=[-1,1]) [i*sp/2, j*sp/2, 0]];
echo(str("die=",die," block ",W,"x",W," halves ",H+ze," / ",H+pin_h," mm tall"));

function Rz(a)=[[cos(a),-sin(a),0],[sin(a),cos(a),0],[0,0,1]];
function Rx(a)=[[1,0,0],[0,cos(a),-sin(a)],[0,sin(a),cos(a)]];
M = Rx(atan(sqrt(2)))*Rz(45);
h = s/2;
EQ = [ for (v=[[h,h,-h],[h,-h,-h],[h,-h,h],[-h,-h,h],[-h,h,h],[-h,h,-h]]) M*v ];
function at(v,r,z)=[v[0]/norm([v[0],v[1]])*r, v[1]/norm([v[0],v[1]])*r, z];
module orient() rotate([atan(sqrt(2)),0,0]) rotate([0,0,45]) children();

// ---- die ----
pipsets = [ [[0,0]], [[-1,-1],[1,1]], [[-1,-1],[0,0],[1,1]],
  [[-1,-1],[-1,1],[1,-1],[1,1]], [[-1,-1],[-1,1],[0,0],[1,-1],[1,1]],
  [[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]] ];
faces = [[1,[0,90,0]],[2,[-90,0,0]],[3,[0,0,0]],[6,[0,-90,0]],[5,[90,0,0]],[4,[180,0,0]]];
pip_d = pip_r*tan(pip_ang);
module die() difference() {
  minkowski() { cube(s-2*edge_r, center=true); sphere(r=edge_r, $fn=16); }
  for (f=faces) rotate(f[1]) for (p=pipsets[f[0]-1])
    translate([p[0]*pip_sp, p[1]*pip_sp, s/2]) {
      translate([0,0,-pip_d]) cylinder(h=pip_d+0.01, r1=0, r2=pip_r, $fn=24);
      cylinder(h=0.5, r=pip_r, $fn=24); }
}
module cavities() for (c=CEN) translate(c) orient() die();

// ---- parting surface ----
TRIS = [ for (i=[0:5]) let(a=EQ[i], b=EQ[(i+1)%6],
           a1=at(a,r1,a[2]), b1=at(b,r1,b[2]), a2=at(a,r2,0), b2=at(b,r2,0))
         each [[[0,0,0],a,b],[a,b,b1],[a,b1,a1],[a1,b1,b2],[a1,b2,a2]] ];
module hex(r) polygon([for (v=EQ) let(q=at(v,r,0)) [q[0],q[1]]]);
module prisms(zend) for (t=TRIS) hull() for (p=t) {
  translate(p) cube(0.01,center=true); translate([p[0],p[1],zend]) cube(0.01,center=true); }
module above() {
  for (c=CEN) translate(c) prisms(H+5);
  linear_extrude(H+5) difference(){ square(W+2,center=true); for (c=CEN) translate(c) hex(r2); }
}
module below() {
  for (c=CEN) translate(c) prisms(-H-5);
  translate([0,0,-H-5]) linear_extrude(H+5)
    difference(){ square(W+2,center=true); for (c=CEN) translate(c) hex(r2); }
}

// ---- features (on flat plane, z in [-gutter_d, gutter_d]) ----
module flash2d() {
  for (c=CEN) translate(c) difference(){ hex(rg); hex(r2-0.01); }
  for (c=CEN) {   // vents: outward in x and y from each gutter to block edge
    translate([c[0]+sign(c[0])*(W/4), c[1]]) square([W/2, vent_w], center=true);
    translate([c[0], c[1]+sign(c[1])*(W/4)]) square([vent_w, W/2], center=true);
  }
}
module flash() translate([0,0,-gutter_d]) linear_extrude(2*gutter_d) difference(){
  flash2d(); for (c=CEN) translate(c) hex(r2-0.01); }
PINS = [[1,1],[1,-1],[-1,1]];          // corner (-1,-1) empty = key
pin_xy = W/2 - pin_r - 2;
module pins(c=0) for (p=PINS) translate([p[0]*pin_xy, p[1]*pin_xy, 0]) {
  translate([0,0,-H]) cylinder(h=H+pin_h*0.6+c, r=pin_r+c);
  translate([0,0,pin_h*0.6+c-0.001]) cylinder(h=pin_h*0.4+c, r1=pin_r+c, r2=(pin_r+c)*0.6);
}
module pry() for (p=[[W/2,0],[-W/2,0]]) translate([p[0]-2.5,p[1]-2.5,-0.8]) cube([5,5,1.6]);
module block() translate([0,0,-H]) linear_extrude(2*H) offset(r=3) square(W-6,center=true);

module top_half() difference() {
  intersection() { block(); above(); }
  cavities(); flash(); pins(clear); pry();
  for (c=CEN) translate(c+[0,0,zv-1]) cylinder(d=bore_d, h=H);
}
module bottom_half() difference() {
  union() { intersection() { block(); below(); } pins(); }
  cavities(); flash(); pry();
  for (c=CEN) translate(c+[0,0,-H-1]) cylinder(d=bore_d, h=H+2-zv);
}

if (PART=="top")    translate([0,0,H]) rotate([180,0,0]) top_half();
if (PART=="bottom") translate([0,0,H]) bottom_half();
if (PART=="both") { bottom_half(); translate([0,0,20]) top_half(); }
