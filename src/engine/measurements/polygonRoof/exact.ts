// Exact shared binary lattice for binary64 inputs. The extra low bit
// represents half-distances without rounding any supplied coordinate.
const data = new DataView(new ArrayBuffer(8));
function decode(n:number):[bigint,number]{
 if(!Number.isFinite(n))throw Error('non-finite lattice coordinate');
 if(n===0)return [0n,0];
 data.setFloat64(0,n);
 const bits=data.getBigUint64(0);
 const exp=Number((bits>>52n)&2047n);
 let integer=(bits&((1n<<52n)-1n))+(exp?1n<<52n:0n);
 let power=exp?exp-1075:-1074;
 while((integer&1n)===0n){integer>>=1n;power++;}
 return [(bits>>63n)?-integer:integer,power];
}
export function lattice(values:number[]){
 const repr=values.map(decode);
 const exponent=Math.min(...repr.filter(([i])=>i!==0n).map(([,p])=>p))-1;
 if(exponent< -980)throw Error('unsupported binary coordinate scale');
 const encode=(n:number)=>{
  const [i,p]=decode(n);
  if(i&&p<exponent)throw Error('coordinate outside exact lattice');
  return i<<BigInt(p-exponent);
 };
 const decodeNumber=(n:bigint)=>Number(n)*2**exponent;
 return {encode,decodeNumber};
}
