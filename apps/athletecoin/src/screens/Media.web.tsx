import React, { useState } from 'react';

const clips = {
  jordan: ['Player card', 'Michael Jordan • Unofficial concept card'],
  coin: ['ATHX', 'AthleteCoin • Token artwork'],
  devices: ['Device setup', 'Prototype • Connecting an ISO machine'],
  cards: ['Collectibles', 'Prototype • Player cards and lightning bolts'],
  star: ['Shooting Star', 'Prototype • Game preview'],
} as const;
type Clip = keyof typeof clips;
const base = '/highlights/';
const gold = '#ffbe55';
const frame: React.CSSProperties = { background: '#101010', borderRadius: 18, overflow: 'hidden', border: '1px solid #36312b', margin: '0 0 18px', color: 'white', fontFamily: 'system-ui, sans-serif' };

function Player({ name, play = false, compact = false }: { name: Clip; play?: boolean; compact?: boolean }) {
  const [error, setError] = useState(false);
  const label = clips[name][1];
  const style: React.CSSProperties = { width: '100%', height: compact ? 180 : name === 'jordan' ? 'auto' : 'min(48vh, 360px)', display: 'block', objectFit: 'contain', background: 'black' };
  return <figure style={frame}>
    {error ? <img src={base + name + '.jpg'} alt={label} style={style} /> :
      <video aria-label={label} src={base + name + '.mp4'} poster={base + name + '.jpg'}
        playsInline muted controls autoPlay={play} preload={play ? 'metadata' : 'none'}
        onError={() => setError(true)} style={style} />}
    <figcaption style={{padding:'10px 14px', color: gold, fontSize: 13, fontWeight: 650}}>
      {label}{error && ' • Video unavailable'}
    </figcaption>
  </figure>;
}

export function Feature({name}: {name: 'coin' | 'jordan'}) {
  const motion = typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return <Player name={name} play={motion} compact={name === 'coin'} />;
}

export function MachineBanner() {
  return <img src={base + 'machine.jpg'} alt="Earn ATHX for real performance on an AthleteCoin isokinetic machine"
    style={{width:'100%', aspectRatio:'2 / 1', borderRadius:16, marginBottom:18}} />;
}

export function Highlights() {
  const [selected, select] = useState<Clip | null>(null);
  return <section aria-label="AthleteCoin videos" style={{fontFamily:'system-ui, sans-serif', color:'white', marginBottom:16}}>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10}}>
      <h2 style={{fontSize:20, margin:0}}>Highlights</h2>
      {selected ? <button type="button" onClick={() => select(null)} style={{background:'transparent',border:0,color:gold,fontWeight:700,padding:12}}>Close video ×</button> :
        <span style={{color:gold,fontSize:11,fontWeight:800,letterSpacing:1.4}}>5 VIDEOS</span>}
    </div>
    {selected && <Player key={selected} name={selected} play />}
    <div style={{display:'flex', overflowX:'auto', gap:10, paddingBottom:8, scrollSnapType:'x proximity'}}>
      {(Object.keys(clips) as Clip[]).map(name => (
        <button key={name} type="button" aria-pressed={selected === name} aria-label={'Watch ' + clips[name][0]}
          onClick={() => select(name === selected ? null : name)}
          style={{...frame, margin:0, padding:0, cursor:'pointer', flex:'0 0 136px', scrollSnapAlign:'start', textAlign:'left',
            borderColor:selected === name ? gold : '#353535', borderRadius:14}}>
          <img alt="" src={base + name + '.jpg'} style={{background:'#000',display:'block',width:'100%',height:88,objectFit:name === 'coin' ? 'contain' : 'cover'}} />
          <span style={{display:'block',fontWeight:700,fontSize:13,padding:'12px 8px'}}>
            <span style={{color:gold,marginRight:6}}>{selected === name ? '×' : '▶'}</span>{clips[name][0]}
          </span>
        </button>
      ))}
    </div>
  </section>;
}
