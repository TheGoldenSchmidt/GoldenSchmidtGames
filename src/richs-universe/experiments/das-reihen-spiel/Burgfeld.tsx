import { useId, type CSSProperties } from "react";

const castle = new URL("./burg.webp", import.meta.url).href;
const riders = [
  new URL("./bronze.webp", import.meta.url).href,
  new URL("./schiefer.webp", import.meta.url).href,
];
const names = ["I", "II", "III"];
const cells = Array.from({ length: 20 }, (_, i) => i);

type Props = {
  draft?: number[];
  side?: 0 | 1;
  armies?: [number[] | null, number[] | null];
  visibleThrough?: number;
  clash?: boolean;
  showOwn?: boolean;
};

function Castle({ x, y, size, mirror = false }: { x: number; y: number; size: number; mirror?: boolean }) {
  return <g transform={`translate(${x} ${y}) scale(${mirror ? -1 : 1} 1)`} style={{mixBlendMode:"multiply"}}>
    <image href={castle} x={-size / 2} y={-size} width={size} height={size}/>
  </g>;
}

function Rider({ height, side }: { height: number; side: number }) {
  return <>
    <ellipse rx={height * .22} ry={height * .058} fill={side ? "#495970" : "#97653a"}/>
    <image href={riders[side]} x={-height * .34} y={-height} width={height * .68} height={height}/>
  </>;
}

function Road({ from, to }: { from: number[]; to: number[] }) {
  const mid = (from[0] + to[0]) / 2;
  const d = `M${from} C${mid},${from[1]} ${mid},${to[1]} ${to}`;
  return <g fill="none" strokeLinecap="round"><path d={d} stroke="#8c805e" strokeWidth="14"/><path d={d} stroke="#cbb68f" strokeWidth="11"/></g>;
}

function Setup({ draft, side }: { draft: number[]; side: number }) {
  return <>
    {names.map((name, r) => {
      const y = 156 + r * 96;
      return <g key={name}>
        <Road from={[100,250]} to={[195,y]}/><Road from={[900,250]} to={[805,y]}/>
        {cells.map(c => <rect key={c} x={195+c*30.5} y={y-15} width="30.5" height="30" fill={c%2 ? "#bfa981" : "#dfc99e"} stroke="#8f805f"/>)}
        <path d={`M500 ${y-20}v39`} stroke="#574d3a" strokeWidth="2"/>
        <text x="500" y={y-27}>{name}</text>
        {Array.from({length:draft[r]}, (_, i) => <g key={i} transform={`translate(${210+i*30.5} ${y+11})`}><Rider side={side} height={49}/></g>)}
      </g>;
    })}
    <Castle x={85} y={256} size={157}/><Castle x={915} y={256} size={157} mirror/>
    <text x="84" y="281">Deine Burg</text><text x="915" y="281">Gegenburg</text>
  </>;
}

function project(lateral: number, depth: number) {
  return [500 + lateral * (.20 + .80 * depth ** 2), 128 + 324 * (.18 * depth + .82 * depth ** 2)];
}

function Battle({ armies, visibleThrough = -1, clash, showOwn }: Props) {
  const pieces = [];
  for (let lane = 0; lane < 3; lane++) {
    for (const side of [0,1]) {
      if (lane > visibleThrough && (side === 1 || !showOwn)) continue;
      const count = armies?.[side]?.[lane] ?? 0;
      const pairs = Math.min(count, armies?.[1-side]?.[lane] ?? 0);
      const active = clash && lane === visibleThrough;
      for (let i=0; i<count; i++) {
        const lost = i < pairs;
        if (lane <= visibleThrough && !active && lost) continue;
        const sign = side ? -1 : 1;
        const start = .5 + sign * (.025+i*.05);
        const end = lane > visibleThrough ? start : .5 + sign * (lost ? .009 : .04+(i-pairs)*.05);
        const offset = (lane-1)*260 + (side ? 10 : -10);
        const [x,y] = project(offset,end);
        const [sx,sy] = project(offset,start);
        pieces.push({x,y,sx,sy,side,active,lost,height:18+end**2*68,key:`${lane}-${side}-${i}-${active}`});
      }
    }
  }
  return <>
    <path d="M0 104 Q80 43 171 94 T360 86 T555 91 T765 87 T1000 91 V130 H0Z" fill="#bcb69a"/>
    <Castle x={500} y={132} size={126} mirror/>
    {names.map((name,i) => {
      const lateral = (i-1)*260;
      return <g key={name}>
        <Road from={[500,123]} to={project(lateral,0)}/><Road from={project(lateral,1)} to={[500,502]}/>
        {cells.map(c => {
          const points = [project(lateral-39,c/20),project(lateral+39,c/20),project(lateral+39,(c+1)/20),project(lateral-39,(c+1)/20)];
          return <polygon key={c} points={points.join(" ")} fill={(c+i)%2 ? "#c3ac84" : "#decca4"} stroke="#918467"/>;
        })}
        <text x={500+lateral} y="478">{name}</text>
      </g>;
    })}
    {pieces.sort((a,b)=>a.y-b.y).map(p => <g key={p.key} transform={`translate(${p.x} ${p.y})`}>
      <g className={p.active ? "ru-burgfeld__charge" : undefined}
        style={{"--from-x": (p.sx-p.x)+"px", "--from-y": (p.sy-p.y)+"px"} as CSSProperties}>
        <g className={p.active && p.lost ? "ru-burgfeld__loss" : undefined}><Rider side={p.side} height={p.height}/></g>
      </g>
    </g>)}
    {clash && (armies?.[0]?.[visibleThrough] ?? 0)>0 && (armies?.[1]?.[visibleThrough] ?? 0)>0 &&
      <g key={visibleThrough} transform={`translate(${project((visibleThrough-1)*260,.5).join(" ")})`}>
        <path className="ru-burgfeld__spark" d="M-13 -26l26 22m-26 0l26-22m-13-4v8" fill="none" stroke="#fff1b1" strokeWidth="3"/>
      </g>}
    <Castle x={500} y={581} size={155}/>
  </>;
}

function noise(i: number) {
  const n = Math.sin(i*12.9898+78.233)*43758.5453;
  return n-Math.floor(n);
}

export default function Burgfeld(props: Props) {
  const id = useId().replace(/:/g,"");
  const setup = !!props.draft;
  return <svg className="ru-burgfeld" viewBox="0 0 1000 510" role="img"
    aria-label={setup ? "Aufstellung aus der Vogelperspektive: drei Wege zwischen zwei Burgen" : "Spielfeld aus Sicht der bronzenen Burg"}>
    <defs>
      <linearGradient id={id+"ground"} x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#d7cba8"/><stop offset=".52" stopColor="#eee3c5"/><stop offset="1" stopColor="#c7bd98"/></linearGradient>
      <pattern id={id+"grain"} width="13" height="11" patternUnits="userSpaceOnUse"><path d="M2 3h1m8 5h1" stroke="#766341" opacity=".14"/></pattern>
    </defs>
    <rect width="1000" height="510" fill={`url(#${id}ground)`}/><rect width="1000" height="510" fill={`url(#${id}grain)`}/>
    {Array.from({length:135},(_,i)=>{
      const x=noise(i+70)*1000,y=noise(i+245)*498;
      if (setup ? y>=96 && y<=407 : y<=125 || Math.abs(x-500)<=130+(y-125)*1.05) return null;
      return <g key={i} transform={`translate(${x} ${y}) scale(${.4+noise(i+35)*.6})`}><path d="M0 0v-12" stroke="#706c4d"/><path d="M-5-4l5-13 5 13z" fill="#788163"/><path d="M-4-9l4-12 4 12z" fill="#92967a"/></g>;
    })}
    {props.draft ? <Setup draft={props.draft} side={props.side ?? 0}/> : <Battle {...props}/>}
  </svg>;
}
