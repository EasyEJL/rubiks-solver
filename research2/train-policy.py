"""Train a small inverse-move policy and depth classifier on independent walks."""
import argparse
import base64
import json
import subprocess
from pathlib import Path
import time

import numpy as np
import torch
from torch import nn

cli = argparse.ArgumentParser()
cli.add_argument("--steps", type=int, default=12000)
cli.add_argument("--batch", type=int, default=1536)
cli.add_argument("--output", default=".work/learned-policy.json")
cli.add_argument("--relative", action="store_true")
args = cli.parse_args()
torch.manual_seed(237591)
torch.set_num_threads(2)
device = "cuda"
mat = json.loads(subprocess.check_output(["node","-e",
    "const {internals:i}=require('./vendor/min2phase.cjs'); console.log(JSON.stringify(i.moveCube.map(m=>[m.ca,m.ea])))"]))
mapping = torch.tensor([[*(x & 15 for x in c), *(8+(x & 15) for x in e)] for c,e in mat],device=device)
delta = torch.tensor([[*(x >> 4 for x in c), *(x >> 4 for x in e)] for c,e in mat],device=device)
period = torch.tensor([3]*8+[2]*12,device=device)
solved = torch.tensor([*(i*3 for i in range(8)),*(i*2 for i in range(12))],device=device)
legal = []
for last in range(7):
    moves = [m for m in range(18) if last==6 or (m//3!=last and m//3+3!=last)]
    legal.append((moves*60)[:180])
legal = torch.tensor(legal,device=device)
features = torch.arange(20,device=device)*24
rf = json.loads(subprocess.check_output(["node","-e","console.log(JSON.stringify(require('./research2/rotation-features.cjs')))"]))
rotation=torch.tensor(rf['raw'],device=device)
relation=torch.tensor(rf['relative'],device=device)
pairs=torch.tensor(rf['pairs'],device=device)
pairbase=480+torch.arange(len(rf['pairs']),device=device)*24
first=192 if args.relative else 256
input_size=480+(len(rf['pairs'])*24 if args.relative else 0)
net = nn.Sequential(nn.Linear(input_size,first),nn.ReLU(),nn.Linear(first,240),nn.ReLU(),
                    nn.Linear(240,192),nn.ReLU(),nn.Linear(192,128),nn.ReLU(),nn.Linear(128,36)).to(device)
opt = torch.optim.AdamW(net.parameters(), lr=0.0015)

def sample():
    n=args.batch
    st=solved.repeat(n,1)
    last=torch.full((n,),6,device=device)
    # Keep states from all depths to learn both the local and diffuse regimes.
    states=[]; targets=[]
    for d in range(18):
        move=legal[last,torch.randint(180,(n,),device=device)]
        prev=st.gather(1,mapping[move])
        ori=prev%period
        st=prev-ori+(ori+delta[move])%period
        last=move//3
        states.append(st.to(torch.uint8))
        targets.append((move+2-2*(move%3)).to(torch.uint8))
    return torch.stack(states),torch.stack(targets)

def save(step):
    blocks=[]
    for layer in net:
        if not isinstance(layer,nn.Linear):
            continue
        w=layer.weight.detach().float().cpu().numpy()
        scales=np.maximum(1e-9,np.max(np.abs(w),axis=1)/127).astype('<f4')
        q=np.rint(w/scales[:,None]).clip(-127,127).astype(np.int8)
        def b64(x): return base64.b64encode(x.tobytes()).decode("ascii")
        blocks.append(dict(rows=w.shape[0],cols=w.shape[1],q=b64(q),scale=b64(scales),bias=b64(layer.bias.detach().cpu().numpy().astype('<f4'))))
    p=Path(args.output)
    p.with_suffix('.tmp').write_text(json.dumps(dict(step=step,relative=args.relative,layers=blocks),separators=(',',':')),encoding='ascii')
    p.with_suffix('.tmp').replace(p)

start=time.monotonic()
for step in range(args.steps):
    if step%18==0:
        st,target=sample()
        perm=torch.randperm(18*args.batch,device=device)
    ids=perm[(step%18)*args.batch:(step%18+1)*args.batch]
    d=ids//args.batch
    ix=ids%args.batch
    codes=st[d,ix].long()
    x=torch.zeros((args.batch,input_size),device=device)
    x.scatter_(1,codes+features,1.)
    if args.relative:
        rot=rotation[torch.arange(20,device=device),codes]
        x.scatter_(1,pairbase+relation[rot[:,pairs[:,0]],rot[:,pairs[:,1]]],1.)
    y=target[d,ix].long()
    scores=net(x)
    loss=nn.functional.cross_entropy(scores[:,:18],y)+0.55*nn.functional.cross_entropy(scores[:,18:],d)
    opt.zero_grad(set_to_none=True)
    loss.backward()
    opt.step()
    if step==args.steps*3//4:
        for group in opt.param_groups: group['lr']*=0.35
    if step%200==199:
        difficult=d>=13
        logits=scores[:,:18][difficult]
        quality=(logits.topk(3).indices==y[difficult,None]).any(1).float().mean().item()
        print(step+1,round(time.monotonic()-start,1),round(loss.item(),3),round(quality,3),flush=True)
        save(step+1)
