/** Largest remainder: independent integer rounding can sum to 99/101.
 * Include incomplete rows as a real cohort, never reallocate them to known states. */
export function wholePercentages(counts: readonly number[]): number[] {
  const total=counts.reduce((sum,n)=>sum+n,0);
  if(total<=0)return counts.map(()=>0);
  const scaled=counts.map(n=>100*n/total);
  const result=scaled.map(Math.floor);
  const order=scaled.map((v,i)=>({i,fraction:v-result[i]})).sort((a,b)=>b.fraction-a.fraction||a.i-b.i);
  const remaining=100-result.reduce((sum,n)=>sum+n,0);
  for(let i=0;i<remaining;i++)result[order[i].i]++;
  return result;
}
