import { SimpleFilter, SoundTouch } from 'soundtouchjs';

self.onmessage = ({data}: MessageEvent<{channels:Float32Array[];rate:number;shift:number}>) => {
 const {channels,rate,shift}=data;
 try {
 const length=channels[0].length, count=channels.length;
 const wav=new ArrayBuffer(44+length*count*2), v=new DataView(wav);
 const tag=(offset:number,text:string)=>{for(let i=0;i<text.length;i++)v.setUint8(offset+i,text.charCodeAt(i));};
 tag(0,'RIFF');v.setUint32(4,wav.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,count,true);v.setUint32(24,rate,true);v.setUint32(28,rate*count*2,true);v.setUint16(32,count*2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,wav.byteLength-44,true);
 const pipe=new SoundTouch();pipe.pitchSemitones=shift;
 const filter=new SimpleFilter({extract(target,frames,pos){for(let i=0;i<frames;i++){target[2*i]=channels[0][pos+i]??0;target[2*i+1]=(channels[1]??channels[0])[pos+i]??0;}return frames;}},pipe);
 const chunk=new Float32Array(8192);let last=-1;
 for(let pos=0;pos<length;){const n=Math.min(length-pos,4096);if(shift&&filter.extract(chunk,n)!==n)throw Error('Incomplete audio');for(let i=0;i<n;i++)for(let c=0;c<count;c++){const x=Math.max(-1,Math.min(1,shift?chunk[i*2+c]:channels[c][pos+i]));v.setInt16(44+((pos+i)*count+c)*2,x*(x<0?32768:32767),true);}pos+=n; const progress=Math.floor(100*pos/length);if(progress!==last){self.postMessage({progress});last=progress;}}
 self.postMessage({wav},{transfer:[wav]});
 }catch{self.postMessage({error:true});}
};
