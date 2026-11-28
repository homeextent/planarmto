import {plus,times,shl,div,rem} from './roofPolygonArithmetic';
import {recognizeDimension,numericDimension} from './precisionDrafting';
export type Rational=Readonly<{n:bigint;d:bigint}>;
export const abs=(x:bigint)=>x<0n?-x:x;
export const bits=(x:bigint)=>abs(x).toString(2).length;
function gcd(a:bigint,b:bigint):bigint {
 a=abs(a);b=abs(b);
 while(b!==0n)[a,b]=[b,rem(a,b)];
 return a;
}
export function ratio(n:bigint,d=1n):Rational{
 if(d<=0n)throw Error('invalid-denominator');
 const divisor=gcd(n,d);
 return {n:bound(div(n,divisor)),d:bound(div(d,divisor))};
}
export const text=(r:Rational)=>r.n+'/'+r.d;
export const minus=(a:Rational,b:Rational)=>ratio(temporarySum(product(a.n,b.d),-product(b.n,a.d)),product(a.d,b.d));
const add=(a:Rational,b:Rational)=>ratio(temporarySum(product(a.n,b.d),product(b.n,a.d)),product(a.d,b.d));
const multiply=(a:Rational,b:Rational)=>ratio(product(a.n,b.n),product(a.d,b.d));
export const compare=(a:Rational,b:Rational)=>temporarySum(product(a.n,b.d),-product(b.n,a.d));
function decimal(s:string):Rational{
 const [whole,fraction='']=s.split('.');
 return ratio(BigInt(whole+fraction),10n**BigInt(fraction.length));
}
export const ROOF_DIMENSION_TEXT_LIMIT=256;
export const roofDimensionResourceError='Dimension is too long or precise. Enter a shorter equivalent measurement.';
function bound(value:bigint,limit=16384){
 if(bits(value)>limit)throw Error(roofDimensionResourceError);
 return value;
}
const temporary=(width:number)=>{
 if(width>32768)throw Error(roofDimensionResourceError);
};
export function product(a:bigint,b:bigint){
 return times(a,b);
}
function temporarySum(a:bigint,b:bigint){
 return plus(a,b);
}
export const sum=(a:bigint,b:bigint)=>bound(temporarySum(a,b));
function shift(a:bigint,power:number){
 return shl(a,BigInt(power));
}
const units:Record<string,Rational>={
 ft:ratio(1n),feet:ratio(1n),"'":ratio(1n),in:ratio(1n,12n),'"':ratio(1n,12n),
 m:ratio(1250n,381n),cm:ratio(25n,762n),mm:ratio(5n,1524n),
};
const invalidDimension='Enter one positive dimension using feet, inches or metric units.';
export function length(input:string,metric=false):Rational{
 if(input.length>ROOF_DIMENSION_TEXT_LIMIT)throw Error(roofDimensionResourceError);
 if(input.match(/[0-9]+(?:\.[0-9]+)?/g)?.some(token=>token.replace('.','').length>32))
  throw Error(roofDimensionResourceError);
 const parsed=recognizeDimension(input);
 if(!parsed)throw Error(invalidDimension);
 if(parsed.kind==='scalar'){
  if(numericDimension(parsed,metric)===null)throw Error(invalidDimension);
  return multiply(decimal(parsed.value),units[parsed.unit??(metric?'m':'ft')]);
 }
 const denominator=BigInt(parsed.denominator??'1');
 if(denominator===0n)throw Error(invalidDimension);
 const fraction=ratio(BigInt(parsed.numerator??'0'),denominator);
 const inches=add(decimal(parsed.inches??'0'),fraction);
 if(compare(inches,ratio(12n))>=0n)
  throw Error('The inches portion of a feet-and-inches dimension must be less than 12. Enter the equivalent dimension in feet and inches.');
 const total=add(decimal(parsed.feet),multiply(inches,units.in));
 if(total.n<=0n||!Number.isFinite(rounded(total)))throw Error(invalidDimension);
 return total;
}
const view=new DataView(new ArrayBuffer(8));
export function pointer(value:number):Rational{
 if(!Number.isFinite(value))throw Error('non-finite pointer');
 if(value===0)return ratio(0n);
 view.setFloat64(0,value);
 const b=view.getBigUint64(0),e=Number((b>>52n)&2047n);
 const power=e?e-1075:-1074;
 const n=((b&((1n<<52n)-1n))+(e?1n<<52n:0n))*(b>>63n?-1n:1n);
 return power>=0?ratio(shift(n,power)):ratio(n,shift(1n,-power));
}
export function rounded(r:Rational):number{
 if(r.n===0n)return 0;
 const n=abs(r.n),d=r.d;
 let exponent=bits(n)-bits(d);
 if(exponent>=0?n<(shift(d,exponent)):(shift(n,-exponent))<d)exponent--;
 const power=Math.max(-1074,exponent-52);
 const num=power<0?shift(n,-power):n;
 const den=power>0?shift(d,power):d;
 let q=div(num,den);
 const twice=shift(rem(num,den),1);
 if(twice>den||twice===den&&(q&1n)===1n)q=plus(q,1n);
 return (r.n<0n?-1:1)*Number(q)*2**power;
}
export function lattice(values:Rational[]){
 const common=bound(product(2n,values.reduce((d,r)=>bound(product(div(d,gcd(d,r.d)),r.d)),1n)));
 const encode=(r:Rational)=>{
  if(rem(common,r.d)!==0n)throw Error('coordinate outside common scale');
  return bound(product(r.n,div(common,r.d)));
 };
 return {common,encode,exact:(i:bigint)=>ratio(i,common),decodeNumber:(i:bigint)=>rounded(ratio(i,common))};
}
