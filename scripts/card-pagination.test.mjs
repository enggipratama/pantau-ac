import test from "node:test";
import assert from "node:assert/strict";
import { fullRowPageSize, fullRowPageSizes } from "../src/lib/card-pagination.ts";

test("card pages fill the actual column count without changing card tracks", ()=>{
  assert.deepEqual(fullRowPageSizes([10,20,50],4),[12,20,52]);
  assert.deepEqual(fullRowPageSizes([10,20,50],3),[12,21,51]);
  assert.deepEqual(fullRowPageSizes([10,20,50],1),[10,20,50]);
  assert.deepEqual(fullRowPageSizes([12,24,48],5),[15,25,50]);
});
test("all records appear exactly once and only the last page may be partial", ()=>{
  for(let count=0;count<=85;count++)for(let columns=1;columns<=10;columns++)for(const requested of [4,5,6,10,12,20,24,48,50]){
    const source=Array.from({length:count},(_,id)=>id);
    const pageSize=fullRowPageSize(requested,columns);
    const pages=Array.from({length:Math.ceil(count/pageSize)},(_,p)=>source.slice(p*pageSize,(p+1)*pageSize));
    assert.deepEqual(pages.flat(),source);
    assert.ok(pages.slice(0,-1).every(page=>page.length%columns===0));
    assert.ok(pageSize>=requested&&pageSize<requested+columns);
  }
});
