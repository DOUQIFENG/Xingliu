// Reproducible programming environments. Keep all outcomes of a program in
// the same split. Labels come from the compiler's own bounded verifier.
const S=require('../engine').studio;
const rows=[];
for(let i=0;i<108;i++){
  const test=i>=81,a=(test?'存量':'x')+i,b=(test?'消耗':'y')+i,fn='结算'+i,r=i%9;
  const rules=[
    '结果 == A - B','结果 + B == A','结果 == A + (0 - B)',
    '结果 >= 0 且 结果 <= A','结果 == 最大(0, A - B)','结果 >= 0 且 结果 <= 最大(0, A - B)',
    '结果 == 绝对值(A - B)','结果 >= 0 且 结果 * 结果 == (A-B) * (A-B)','结果 >= 0 且 结果 >= B - A'
  ];
  const holdout=['A - B == 结果','A == B + 结果','A + (0 - B) == 结果',
    'A >= 结果 且 0 <= 结果','最大(A - B, 0) == 结果','最大(A - B, 0) >= 结果 且 0 <= 结果',
    '绝对值(B - A) == 结果','(B - A)*(B - A) == 结果 * 结果 且 0 <= 结果','0 <= 结果 且 B - A <= 结果'];
  const rule=(test?holdout:rules)[r].replaceAll('A',a).replaceAll('B',b);
  const code=['函数 '+fn+'('+a+', '+b+') = 待补',...[[67+i,35],[41+i,9+i],[3+i,3+i]].map(([x,y])=>'样例 '+fn+'('+x+', '+y+') => '+(x-y)),
    '保证 '+fn+'(0..'+(3+i%5)+',0..'+(5+i%7)+') => '+rule].join('\n');
  const parsed=S.diagnose(code),plan=S.imagine(code),data=plan.branches.map(branch=>({
    x:S.policyVector(parsed,branch),y:+S.diagnose(branch.candidate).ok
  }));
  if(data.length!==3||data.filter(t=>t.y).length!==1)throw Error(fn+' has no unique survivor');
  rows.push({i,split:test?'test':'train',data});
}
console.log(JSON.stringify(rows));
