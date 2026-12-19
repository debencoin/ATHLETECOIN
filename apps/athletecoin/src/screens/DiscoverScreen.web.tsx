import React, { useState } from 'react';
import { Screen, useAuth } from '@athx/mobile-kit';
import { Feature } from './Media';

const catalog = [
  {name:'Legendary Speed Bolt', image:20301, kind:'Bolts', tier:'Legendary', perk:'Speed training', price:0},
  {name:'Rookie Edition', image:20321, kind:'Cards', tier:'Epic', perk:'+5% ATHX earnings', price:2500},
  {name:'Speed Series', image:20509, kind:'Cards', tier:'Rare', perk:'+3% ATHX earnings', price:1800},
  {name:'Power Series', image:20520, kind:'Cards', tier:'Rare', perk:'+3% watt rewards', price:1500},
  {name:'Speed Bolt', image:20409, kind:'Bolts', tier:'Rare', perk:'+5% ATHX earnings', price:1500},
  {name:'Endurance Bolt', image:20288, kind:'Bolts', tier:'Epic', perk:'+10% XP gain', price:1200},
  {name:'Power Bolt', image:20279, kind:'Bolts', tier:'Epic', perk:'+3% watt rewards', price:1200},
];
type Item = typeof catalog[number];
const gold = '#ffaf55';
const button:React.CSSProperties = {borderRadius:24,border:'1px solid #363639', background:'#19191b',color:'white',padding:'10px 13px',minHeight:42,fontSize:13,fontWeight:700,cursor:'pointer'};
const artwork = (item:Item) => '/highlights/'+item.image+'.jpg';
const price = (item:Item) => item.price ? item.price.toLocaleString()+' ATHX' : 'Coming soon';
const tiers: Record<string,string> = {Legendary:gold, Rare:'#64dbff', Epic:'#d0a1ff'};
export function DiscoverScreen() {
  const { user } = useAuth();
  const storageKey = 'athx.wishlist.v1.'+(user?.username ?? 'guest-preview');
  return <Screen><Showcase key={storageKey} storageKey={storageKey} /></Screen>;
}

function Showcase({storageKey}:{storageKey:string}) {
  const [category,filter] = useState('All');
  const [query,search] = useState('');
  const [active,setActive] = useState<Item|null>(null);
  const [temporary,warn] = useState(false);
  const [saved,save] = useState<number[]>(()=>{
    try {
      const ids = JSON.parse(localStorage.getItem(storageKey) || '[]');
      return Array.isArray(ids) ? ids.filter(id=>catalog.some(c=>c.image===id)) : [];
    } catch {return []}
  });
  function toggle(id:number) {
    const next = saved.includes(id) ? saved.filter(n=>n!==id) : [...saved,id];
    save(next);
    try {localStorage.setItem(storageKey,JSON.stringify(next));warn(false)} catch {warn(true)}
  }
  const matches = catalog.filter(x=>(category==='All'||category===x.kind||(category==='Wishlist'&&saved.includes(x.image))) &&
    [x.name,x.tier,x.perk].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return <div style={{fontFamily:'system-ui, sans-serif',color:'#fff',paddingTop:10}}>
    <div style={{fontWeight:800,color:gold,fontSize:11,letterSpacing:2}}>DISCOVER   /   PREVIEW</div>
    <h1 style={{margin:'3px 0 14px',fontSize:28}}>Marketplace</h1>
    <input type="search" aria-label="Search collectibles" placeholder="Search cards, bolts or rarity" value={query}
      onChange={e=>search(e.target.value)} style={{...button,boxSizing:'border-box',cursor:'text',fontSize:16,fontWeight:400,width:'100%',borderRadius:14}} />
    <div style={{display:'flex',gap:6,flexWrap:'wrap',margin:'12px 0'}}>
      {['All','Cards','Bolts','Wishlist'].map(k=><button key={k} aria-pressed={k===category} onClick={()=>filter(k)}
        style={{...button,padding:'8px 11px',...(category===k?{background:'#ff812d',color:'#120c06'}:{})}}>{k}{k==='Wishlist'?' · '+saved.length:''}</button>)}
    </div>
    <p style={{fontSize:13,color:'#bcb9b5'}}>Preview prices and perks only. Purchases are disabled. {temporary?'Storage unavailable. Changes last until you leave this tab.':'Wishlist saved in this browser.'}</p>
    {!matches.length && <div style={{padding:'32px 0'}}> {category==='Wishlist'&&!saved.length?'Tap a heart to save a collectible.':'No matches. Try another search.'}</div>}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,138px),1fr))',gap:12,marginBottom:24}}>
      {matches.map(item=><article key={item.image} style={{position:'relative',borderRadius:16,border:'1px solid #343437',overflow:'hidden',background:'#161618',maxWidth:330}}>
        <button onClick={()=>setActive(item)} aria-label={'View '+item.name} style={{border:0,padding:0,background:'transparent',color:'white',cursor:'pointer',textAlign:'left',width:'100%'}}>
          <img alt="" src={artwork(item)} style={{display:'block',width:'100%',aspectRatio:'1 / 1',objectFit:'cover'}} />
          <div style={{padding:12}}>
            <strong style={{fontSize:11,letterSpacing:1,color:tiers[item.tier]}}>{item.tier.toUpperCase()}</strong>
            <div style={{fontWeight:800,fontSize:16,marginTop:6,minHeight:40}}>{item.name}</div>
            <div style={{color:'#e1dcd4',fontSize:13}}>{price(item)}</div>
          </div>
        </button>
        <button aria-label={'Wishlist '+item.name} aria-pressed={saved.includes(item.image)} onClick={()=>toggle(item.image)}
          style={{...button,position:'absolute',right:6,top:6,width:42,padding:0,fontSize:22,background:'#08080bdf',color:saved.includes(item.image)?gold:'white'}}>{saved.includes(item.image)?'♥':'♡'}</button>
      </article>)}
    </div>
    {category==='All'&&!query && <Feature name="jordan" />}
    {active && <dialog ref={el=>{if(el&&!el.open)el.showModal()}} aria-label={active.name} onClose={()=>setActive(null)}
      style={{width:'min(85vw,380px)',padding:0,overflowY:'auto',maxHeight:'88dvh',borderRadius:22,background:'#161617',color:'white',border:'1px solid #555',boxShadow:'0 0 0 100vmax #000b'}}>
      <button style={{...button,position:'absolute',top:10,right:10}} onClick={()=>setActive(null)}>Close ×</button>
      <img alt={active.name} src={artwork(active)} style={{width:'100%',height:'min(38vh,310px)',objectFit:'contain',background:'black'}} />
      <div style={{padding:20}}>
        <strong style={{color:tiers[active.tier]}}>{active.tier} · {active.kind}</strong>
        <h2 style={{margin:'8px 0'}}>{active.name}</h2>
        <div>{price(active)}</div>
        <p>Proposed benefit · {active.perk}</p>
        <p style={{color:'#c2bfba',fontSize:13}}>Concept preview only. No purchase or reward boost is active.</p>
        <button onClick={()=>toggle(active.image)} style={{...button,width:'100%',background:'#ff812d',color:'#120c06'}}>{saved.includes(active.image)?'Remove from wishlist':'Save to wishlist'}</button>
      </div>
    </dialog>}
  </div>
}
