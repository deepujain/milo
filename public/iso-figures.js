// Isometric hairline figures for journey stations in the Iso glow style. Each station icon gets a small object on a
// ground plate; parts classed iso-lit fill with the accent when the station is live. Figures are drawn back to front,
// so paint order is the only depth sort.
const C=Math.cos(Math.PI/6),S=.5;

function figure(draw){
 const parts=[],xs=[],ys=[];
 const P=(x,y,z)=>{const p=[(x-y)*C,(x+y)*S-z];xs.push(p[0]);ys.push(p[1]);return p;};
 const poly=(cls,...q)=>parts.push(`<path class="${cls}" d="M${q.map(p=>`${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z"/>`);
 const box=(x,y,z,w,d,h,cls='')=>{
  poly(`iso-f iso-s ${cls}`,P(x+w,y,z+h),P(x+w,y+d,z+h),P(x+w,y+d,z),P(x+w,y,z));
  poly(`iso-f ${cls}`,P(x,y+d,z+h),P(x+w,y+d,z+h),P(x+w,y+d,z),P(x,y+d,z));
  poly(`iso-f iso-t ${cls}`,P(x,y,z+h),P(x+w,y,z+h),P(x+w,y+d,z+h),P(x,y+d,z+h));
 };
 // Rectangles on the visible faces: front is the y = Y plane, side the x = X plane, top the z = Z plane.
 const front=(Y,x,z,w,h,cls='iso-lit')=>poly(cls,P(x,Y,z),P(x+w,Y,z),P(x+w,Y,z-h),P(x,Y,z-h));
 const side=(X,y,z,w,h,cls='iso-lit')=>poly(cls,P(X,y,z),P(X,y-w,z),P(X,y-w,z-h),P(X,y,z-h));
 const top=(Z,x,y,w,d,cls='iso-lit')=>poly(cls,P(x,y,Z),P(x+w,y,Z),P(x+w,y+d,Z),P(x,y+d,Z));
 const line=(a,b)=>{const p=P(...a),q=P(...b);parts.push(`<path class="iso-d" d="M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${q[0].toFixed(1)} ${q[1].toFixed(1)}"/>`);};
 box(0,0,0,36,36,3,'iso-plate');
 draw({box,front,side,top,line});
 const x0=Math.min(...xs)-2,y0=Math.min(...ys)-2,w=Math.max(...xs)+2-x0,h=Math.max(...ys)+2-y0;
 return `<svg class="iso-fig" viewBox="${x0.toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" aria-hidden="true">${parts.join('')}</svg>`;
}

// Window grids: every cell is a lit pane; a few stay dark so a lit block reads as a building, not a slab.
function panes(put,cols,rows,{x,z,cw,ch,gx,gz,skip=[]}){
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)put(x+c*(cw+gx),z-r*(ch+gz),cw,ch,skip.includes(r*cols+c)?'iso-pane':'iso-lit');
}

const FIGURES={
 merge:k=>{k.box(10,10,3,16,16,30);
  panes((x,z,w,h,c)=>k.front(26,x,z,w,h,c),4,7,{x:11.5,z:31,cw:2.4,ch:2.6,gx:1.2,gz:1.2,skip:[5,14,19]});
  panes((y,z,w,h,c)=>k.side(26,y,z,w,h,c),4,7,{x:24.5,z:31,cw:2.4,ch:2.6,gx:-6,gz:1.2,skip:[2,11,24]});
  k.box(13,13,33,10,10,3);k.line([18,18,36],[18,18,44]);},
 github:k=>{k.box(11,11,3,14,14,26);
  for(let i=0;i<6;i++){k.front(25,12.5,27-i*4,9,2,i%2?'iso-pane':'iso-lit');k.front(25,22.5,27-i*4,1.5,2,'iso-lit');}
  for(let i=0;i<6;i++)k.side(25,23.5,27-i*4,11,1,'iso-pane');},
 eye:k=>{k.box(15,15,3,6,6,16);k.box(11,11,19,14,14,9);
  k.front(25,12.5,26.5,11,5);k.side(25,23.5,26.5,11,5);k.box(10,10,28,16,16,2);},
 terminal:k=>{k.box(5,12,3,26,14,8);k.box(10,15,11,16,3,15);
  k.front(18,11.5,24.5,13,11);k.front(18,13,22,6,1,'iso-pane');k.front(18,13,19.5,9,1,'iso-pane');k.box(8,20,11,10,4,1);},
 wrench:k=>{k.box(5,10,3,26,16,9);k.box(8,13,12,6,6,5);k.box(17,15,12,7,7,3,'iso-hot');
  k.box(26,11,12,2,2,13);k.box(19,11,24,9,5,3);k.front(16,19.5,25.8,8,1.2);},
 pr:k=>{k.box(9,9,3,18,18,14);k.box(8,8,17,20,20,2);k.front(27,12,13,12,4);k.side(27,24,13,12,4,'iso-pane');},
 layers:k=>{k.box(8,8,3,20,20,3);k.box(8,8,9,20,20,3);k.box(8,8,15,20,20,3);k.top(18,10,10,16,16);},
 search:k=>{k.box(16,20,3,3,3,14);k.box(8,19,17,20,3,14);
  k.front(22,10,28.5,16,2.4);k.front(22,10,24.5,12,2.4);k.front(22,10,20.5,14,2.4,'iso-pane');},
 inbox:k=>{k.box(16,16,3,4,4,12);k.box(10,12,15,16,12,10);k.front(24,13,22,10,2);k.side(26,22,22,8,4,'iso-pane');},
 shield:k=>{k.box(6,14,3,5,5,24);k.box(25,14,3,5,5,24);k.box(6,14,27,24,5,4);k.front(19,8,30,20,2);k.box(11,16,10,14,1.5,2,'iso-hot');},
 file:k=>{k.box(9,9,3,18,22,2);k.box(10,8,5,18,22,2);k.box(9,9,7,18,22,2);
  for(let i=0;i<4;i++)k.top(9,11,11+i*4.5,i===3?8:13,1.6);},
 user:k=>{k.box(10,10,3,16,16,20);k.front(26,12.5,20,11,10);k.side(26,23.5,20,11,10,'iso-pane');k.box(9,9,23,18,18,2);},
 message:k=>{k.box(10,19,3,2,2,6);k.box(25,19,3,2,2,6);k.box(7,18,9,22,4,15);
  k.front(22,9.5,21.5,17,2.2);k.front(22,9.5,17.5,13,2.2);k.front(22,9.5,13.5,15,2.2,'iso-pane');},
 book:k=>{k.box(7,10,3,6,16,18);k.box(13,10,3,5,16,14);k.box(18,10,3,7,16,21);
  k.front(26,8.5,17,3,6);k.front(26,14,13,3,5,'iso-pane');k.front(26,19.5,20,4,7);},
 rocket:k=>{k.box(10,10,3,16,16,2);k.box(13,15,5,2,6,6);k.box(21,15,5,2,6,6);k.box(15,15,5,6,6,22);k.box(16,16,27,4,4,4);
  k.front(21,16.5,20,3,3);},
 cube:k=>{k.box(10,10,3,16,16,16);k.front(26,13,15,10,8);}
};

const cache=new Map();
export const ISO_KINDS=Object.keys(FIGURES);
export function isoFigure(kind){
 const key=Object.hasOwn(FIGURES,kind)?kind:'cube';
 if(!cache.has(key))cache.set(key,figure(FIGURES[key]));
 return cache.get(key);
}
