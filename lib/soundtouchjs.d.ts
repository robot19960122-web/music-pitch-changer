declare module 'soundtouchjs' {
 export class SoundTouch { pitchSemitones: number; }
 export class SimpleFilter {
  constructor(source: {extract(target:Float32Array,frames:number,position:number):number}, pipe:SoundTouch);
  extract(target:Float32Array, frames:number):number;
 }
}
