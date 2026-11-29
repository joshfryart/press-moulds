// Two-part press mould for a small pipped d6 (MTG counter die).
// Corner-up layout: die body diagonal = pull axis, so all 6 faces have
// ~35 deg draft. Parting surface follows the 6 "equator" edges (zigzag),
// which self-registers; 3 pins (one oversize) lock the single correct orientation.
// Render: set PART = "top" | "bottom" | "both" | "die".

/* [Die] */
die     = 10;     // finished die edge, mm         (GUESS: 10. Range 8-12)
edge_r  = 0.6;    // die edge/corner rounding, mm  (GUESS)
shrink  = 0.0;    // material shrink %, cavity scales up by this (polymer clay ~0)
pip_r   = die*0.085; // pip radius (0.85 @10mm)
pip_ang = 30;     // pip cone wall angle vs face. <=30 = no undercut on pull
pip_sp  = die*0.28;  // pip grid spacing from face centre

/* [Mould] */
wall     = 3.0;   // material behind deepest cavity point, mm (GUESS)
land     = 0.8;   // cut-off land between cavity and flash gutter
gutter_w = 1.6;   // flash gutter width
gutter_d = 0.6;   // gutter depth per half (channel = 2x)
vent_w   = 1.2;   // radial vent slots gutter -> rim (3x)
bore_d   = 1.5;   // excess-relief bore at each half's deepest corner
pin_r    = 1.5;   // registration pin radius (pin 0 is +0.5 larger = key)
pin_h    = 3.0;   // pin height above parting ridge
clear    = 0.15;  // pin/socket clearance per side (resin)
rim      = 3.5;   // material outside pins
PART     = "both";
$fn = 48;

s   = die*(1+shrink/100);
zv  = s*sqrt(3)/2;           // body-diagonal half length
ze  = s/(2*sqrt(3));         // equator vertex height (+/-)
re  = s*sqrt(2/3);           // equator vertex radius
r_gut_out = re + land + gutter_w;
r_pin = r_gut_out + 1.2 + pin_r + 0.5;
R   = r_pin + pin_r + 0.5 + rim;   // block radius
H   = zv + wall;                   // half height from z=0

// die frame -> mould frame: (1,1,1) -> +z
module orient() rotate([atan(sqrt(2)),0,0]) rotate([0,0,45]) children();
function Rz(a)=[[cos(a),-sin(a),0],[sin(a),cos(a),0],[0,0,1]];
function Rx(a)=[[1,0,0],[0,cos(a),-sin(a)],[0,sin(a),cos(a)]];
M = Rx(atan(sqrt(2)))*Rz(45);
h = s/2;
EQ = [ for (v=[[h,h,-h],[h,-h,-h],[h,-h,h],[-h,-h,h],[-h,h,h],[-h,h,-h]]) M*v ];
function outer(v,r)=[v[0]/norm([v[0],v[1]])*r, v[1]/norm([v[0],v[1]])*r, v[2]];
A0 = atan2(EQ[0][1],EQ[0][0]);    // azimuth of a +ze vertex
// sanity: EQ[0] z should be +ze
echo(str("EQ0 z=",EQ[0][2]," ze=",ze," R=",R," H=",H));

// ---------- die ----------
pipsets = [
  [[0,0]],
  [[-1,-1],[1,1]],
  [[-1,-1],[0,0],[1,1]],
  [[-1,-1],[-1,1],[1,-1],[1,1]],
  [[-1,-1],[-1,1],[0,0],[1,-1],[1,1]],
  [[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]] ];
// face value -> rotation taking +z to that face. 1,2,3 share the top corner.
faces = [[1,[0,90,0]],[2,[-90,0,0]],[3,[0,0,0]],
         [6,[0,-90,0]],[5,[90,0,0]],[4,[180,0,0]]];
pip_d = pip_r*tan(pip_ang);
module pip() translate([0,0,-pip_d]) cylinder(h=pip_d+0.01, r1=0, r2=pip_r, $fn=32);
module pip_cone_ext() translate([0,0,0]) cylinder(h=0.5, r=pip_r, $fn=32);
module die() difference() {
  minkowski() { cube(s-2*edge_r, center=true); sphere(r=edge_r, $fn=16); }
  for (f=faces) rotate(f[1]) for (p=pipsets[f[0]-1])
    translate([p[0]*pip_sp*s/die, p[1]*pip_sp*s/die, s/2]) {
      pip(); pip_cone_ext(); }
}
module cavity() orient() die();

// ---------- parting surface ----------
// region above zigzag surface = union of vertical prisms over its triangles
BIG = R/cos(30)+2;
TRIS = [ for (i=[0:5]) let(a=EQ[i], b=EQ[(i+1)%6], ao=outer(a,BIG), bo=outer(b,BIG))
         each [[[0,0,0],a,b],[a,b,bo],[a,bo,ao]] ];
module above(dz=0) for (t=TRIS) hull() for (p=t) {
  translate(p+[0,0,dz]) cube(0.01,center=true);
  translate([p[0],p[1],H+5]) cube(0.01,center=true); }
module below(dz=0) for (t=TRIS) hull() for (p=t) {
  translate(p+[0,0,dz]) cube(0.01,center=true);
  translate([p[0],p[1],-H-5]) cube(0.01,center=true); }

// ---------- features ----------
module hex2d(r) polygon([for (v=EQ) outer(v,r)]);   // projected cavity outline
module gutter_ring() linear_extrude(height=4*H, center=true) difference() {
  offset(delta=land+gutter_w) projection() cavity();
  offset(delta=land) projection() cavity();
}
module vents() for (k=[0:2]) rotate([0,0,A0+60+120*k])
  translate([0,-vent_w/2,-2*H]) cube([R+1, vent_w, 4*H]);
module gutter_zone() { gutter_ring(); intersection(){ vents();
  linear_extrude(height=4*H,center=true) difference(){ circle(r=R+1); offset(delta=land+0.01) projection() cavity(); } } }
module pins(c=0) for (k=[0:2]) let(r=pin_r+(k==0?0.5:0)+c) rotate([0,0,A0+120*k])
  translate([r_pin,0,0]) {
    translate([0,0,-H]) cylinder(h=H+ze+pin_h*0.6+c, r=r);
    translate([0,0,ze+pin_h*0.6+c-0.001]) cylinder(h=pin_h*0.4+c*2, r1=r, r2=r*0.6);
  }
module notch() for (k=[0,1]) rotate([0,0,A0+30+180*k]) translate([R-2.5,-2.5,-0.8]) cube([3,5,1.6]);
module block() cylinder(r=R, h=2*H, center=true, $fn=96);

module top_half() difference() {
  intersection() { block(); above(); }
  cavity();
  intersection() { gutter_zone(); difference(){ above(); above(gutter_d); } }
  pins(clear);
  translate([0,0,zv-1]) cylinder(d=bore_d, h=H);
  notch();
}
module bottom_half() difference() {
  union() { intersection() { block(); below(); } intersection(){ block(); pins(); } }
  cavity();
  intersection() { gutter_zone(); difference(){ below(); below(-gutter_d); } }
  translate([0,0,-H-1]) cylinder(d=bore_d, h=H+2-zv);
  notch();
}

if (PART=="top")    translate([0,0,H]) rotate([180,0,0]) top_half();  // back on plate
if (PART=="bottom") translate([0,0,H]) bottom_half();
if (PART=="die")    die();
if (PART=="both") { bottom_half(); translate([0,0,12]) top_half(); }
