// Bounded exact arithmetic for polygon Roof dimensional evidence.
type Kind='add'|'subtract'|'multiply'|'shift'|'divide'|'remainder';
export const width=(n:bigint)=>n===0n?0:(n<0n?-n:n).toString(2).length;
const abs=(a:bigint)=>a<0n?-a:a;
const half=1n<<32767n;
const max=half+(half-1n);
const over='Exact arithmetic resource bound.';
function fail(){throw Error(over);}
export function operation(kind:Kind,a:bigint,b:bigint):bigint {
 const x=width(a),y=width(b);
 if(x>32768||y>32768)fail();
 let value:bigint;
 switch(kind){
  case 'add':
  case 'subtract':{
   const v=kind==='add'?b:-b;
   if(Math.max(x,y)===32768&&(a<0n)===(v<0n)&&abs(a)>max-abs(v))fail();
   value=a+v;break;
  }
  case 'multiply':
   if(x&&y&&x+y>32768&&abs(a)>max/abs(b))fail();
   value=a*b;break;
  case 'shift':
   if(b<0n||b>32768n||BigInt(x)+b>32768n)fail();
   value=a<<b;break;
  case 'divide':
  case 'remainder':
   if(b===0n)throw Error('Exact arithmetic division by zero.');
   value=kind==='divide'?a/b:a%b;break;
 }
 return value;
}
export const plus=(a:bigint,b:bigint)=>operation('add',a,b);
export const sub=(a:bigint,b:bigint)=>operation('subtract',a,b);
export const times=(a:bigint,b:bigint)=>operation('multiply',a,b);
export const shl=(a:bigint,b:bigint)=>operation('shift',a,b);
export const div=(a:bigint,b:bigint)=>operation('divide',a,b);
export const rem=(a:bigint,b:bigint)=>operation('remainder',a,b);
