// Follows one run's full agent log in a Herdr tab and exits once the run is done, leaving the tab at a shell.
import {existsSync,openSync,readSync,closeSync,statSync,readFileSync} from 'node:fs';

const [log,done]=process.argv.slice(2);
let at=0;
const drain=()=>{
 if(!existsSync(log))return;
 const size=statSync(log).size;if(size<=at)return;
 const fd=openSync(log,'r'),buf=Buffer.alloc(size-at);readSync(fd,buf,0,buf.length,at);closeSync(fd);at=size;process.stdout.write(buf);
};
process.stdout.write(`\x1b]0;Warp Speed run\x07Following ${log}\n\n`);
const timer=setInterval(()=>{
 drain();
 if(existsSync(done)){drain();clearInterval(timer);process.stdout.write(`\n[Warp Speed] Run ${readFileSync(done,'utf8').trim()}. This tab is now a shell in the run's folder.\n`);}
},500);
