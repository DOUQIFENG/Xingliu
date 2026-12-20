"""Train only the structural proposal scheduler. No source is read outside the generated tasks.
Python 3.10+, NumPy, Node. No pretrained model or network call. Explicit --export updates small weights."""
import argparse, json, math, subprocess, time
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parent.parent
def dataset():
    return json.loads(subprocess.check_output(['node','research/tasks.js'],cwd=root))
def xy(tasks,split):
    data=[row for t in tasks if t['split']==split for row in t['data']]
    return (np.asarray([row['x']+[1] for row in data],np.float32),
            np.asarray([row['y'] for row in data],np.float32))
def init(h,rng):
    dims=dict(enc=(h,49),concept=(h,h),now=(h,h),fork=(h,h),step=(h,h),read=(1,h))
    return {k:rng.standard_normal(shape,dtype=np.float32)/np.float32(math.sqrt(shape[1])) for k,shape in dims.items()}
def forward(w,x):
    a=np.tanh(x@w['enc'].T)
    c=np.tanh(a@w['concept'].T)
    p=np.tanh(c@w['now'].T+a)
    us=[np.tanh(p@w['fork'].T+c)]
    for _ in range(3):us.append(np.tanh(us[-1]@w['step'].T+p))
    return (us[-1]@w['read'].T).ravel(), (a,c,p,us)
def measure(w,x,y):
    logits,_=forward(w,x)
    values=logits.reshape(-1,3)
    targets=y.reshape(-1,3)
    first=np.argmax(values,axis=1)
    return {'groups':len(values),'top1':int(np.sum(targets[np.arange(len(values)),first])),
            'in_source_order':int(np.sum(targets[:,0])),
            'binary_loss':float(np.mean(np.logaddexp(0,logits)-y*logits))}
def update(w,x,y,rate):
    logits,(a,c,p,us)=forward(w,x)
    d=((1/(1+np.exp(-np.clip(logits,-35,35)))-y)/len(y))[:,None]
    du=d@w['read'];w['read']-=rate*(d.T@us[-1])
    rec=np.zeros_like(w['step']);dp=0
    for j in (3,2,1):
        dt=du*(1-us[j]**2)
        rec+=dt.T@us[j-1]
        dp=dp+dt
        du=dt@w['step']
    w['step']-=rate*rec
    del rec
    df=du*(1-us[0]**2);dp+=df@w['fork'];w['fork']-=rate*(df.T@p)
    dt=dp*(1-p**2);dc=df+dt@w['now'];w['now']-=rate*(dt.T@c)
    dt2=dc*(1-c**2);da=dt+dt2@w['concept'];w['concept']-=rate*(dt2.T@a)
    w['enc']-=rate*((da*(1-a**2)).T@x)
def main():
    cli=argparse.ArgumentParser()
    cli.add_argument('--width',type=int,default=16)
    cli.add_argument('--steps',type=int,default=600)
    cli.add_argument('--batch',type=int,default=72)
    cli.add_argument('--export',action='store_true')
    cli.add_argument('--data',type=Path)
    cli.add_argument('--report',type=Path)
    a=cli.parse_args()
    if not (2<=a.width<=5100 and a.steps>=1 and a.batch>=1):cli.error('invalid dimensions')
    if a.export and a.width>128:cli.error('large probes cannot overwrite mobile weights')
    tasks=json.loads(a.data.read_text()) if a.data else dataset()
    x,y=xy(tasks,'train');xt,yt=xy(tasks,'test')
    rng=np.random.default_rng(206);start=time.monotonic();w=init(a.width,rng)
    initial=measure(w,x,y)
    rate=np.float32(.16*min(1,16/a.width))
    for i in range(a.steps):
        idx=rng.choice(len(x),min(a.batch,len(x)),replace=False)
        update(w,x[idx],y[idx],rate)
    summary={'model':'operator-bag,recurrent-3,branch-ranking-only','seed':206,
        'parameters':sum(a.size for a in w.values()),'width':a.width,'steps':a.steps,'batch':min(a.batch,len(x)),
        'start_train':initial,'train':measure(w,x,y),'holdout':measure(w,xt,yt),'seconds':round(time.monotonic()-start,3)}
    if a.export:
        values={name:np.round((data.ravel() if name=='read' else data).astype(np.float64),7).tolist() for name,data in w.items()}
        txt='  const initialPolicy='+json.dumps(values,separators=(',',':'))+';\n'
        (root/'compiler/policy.inc').write_text(txt)
        subprocess.run(['node','compiler/link.js'],cwd=root,check=True)
    if a.report:a.report.write_text(json.dumps(summary,indent=2)+'\n')
    print(json.dumps(summary))
if __name__=='__main__':main()
